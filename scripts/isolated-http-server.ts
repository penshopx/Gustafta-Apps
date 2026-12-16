import express from "express";
import { createServer } from "node:http";
import pg from "pg";
import { writeFile } from "node:fs/promises";
import { isIsolatedHttpTestRuntime } from "../server/lib/isolated-test-runtime";
import { ISOLATED_TEST_USERS } from "../tests/fixtures/isolated-runtime-fixtures";

function requireLocalTestUrl(value: string | undefined, label: string): URL {
  if (!value) throw new Error(`${label} is required`);
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${label} is invalid`);
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  if (
    !["127.0.0.1", "localhost", "::1"].includes(host) ||
    !parsed.pathname.slice(1).endsWith("_integration_test")
  ) {
    throw new Error(`${label} must point to a local disposable integration database`);
  }
  return parsed;
}

async function main() {
  if (!isIsolatedHttpTestRuntime()) {
    throw new Error("This server only starts in NODE_ENV=test isolated mode");
  }
  const appUrl = requireLocalTestUrl(process.env.DATABASE_URL, "DATABASE_URL");
  const testUrl = requireLocalTestUrl(process.env.TEST_DATABASE_URL, "TEST_DATABASE_URL");
  if (appUrl.href !== testUrl.href) {
    throw new Error("Isolated server and test database must be the same local disposable database");
  }

  const verifier = new pg.Pool({ connectionString: testUrl.href, max: 1, connectionTimeoutMillis: 3000 });
  try {
    const identity = await verifier.query("SELECT current_database() AS name");
    const marker = await verifier.query(
      `SELECT marker FROM public.integration_test_isolation_guard
       WHERE marker = $1`,
      ["dedicated-disposable-integration-database"],
    );
    if (
      identity.rows[0]?.name !== decodeURIComponent(testUrl.pathname.slice(1)) ||
      marker.rowCount !== 1
    ) {
      throw new Error("Fresh disposable database identity marker was not verified");
    }
  } finally {
    await verifier.end();
  }

  const app = express();
  app.set("trust proxy", false);
  app.use(express.json({ limit: "256kb" }));
  app.use(express.urlencoded({ extended: false, limit: "256kb" }));

  const allowedUsers = new Set(Object.values(ISOLATED_TEST_USERS));
  app.use((req: any, _res, next) => {
    const actor = String(req.get("x-isolated-test-user") || "");
    const authenticated = allowedUsers.has(actor as typeof ISOLATED_TEST_USERS[keyof typeof ISOLATED_TEST_USERS]);
    req.user = authenticated ? { claims: { sub: actor } } : undefined;
    req.isAuthenticated = () => authenticated;
    next();
  });
  app.get("/__isolated_test_health", (_req, res) => {
    res.json({ ready: true, isolated: true });
  });

  // Import the real route registration only after local DB identity and marker
  // checks pass. This intentionally does not load server/index.ts boot jobs.
  const { registerRoutes } = await import("../server/routes");
  const server = createServer(app);
  await registerRoutes(server, app);

  const requestedPort = Number(process.env.PORT ?? "0");
  if (!Number.isInteger(requestedPort) || requestedPort < 0 || requestedPort > 65535) {
    throw new Error("PORT is invalid");
  }
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(requestedPort, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Isolated HTTP server did not bind TCP");
  const readyFile = process.env.ISOLATED_HTTP_READY_FILE;
  if (readyFile) await writeFile(readyFile, String(address.port), { mode: 0o600 });
  console.log("ISOLATED_HTTP_READY");

  let closing = false;
  const close = async () => {
    if (closing) return;
    closing = true;
    const { pool } = await import("../server/db");
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections?.();
    });
    await pool.end();
  };
  process.once("SIGTERM", () => {
    void close().then(() => process.exit(0)).catch(() => process.exit(1));
  });
  process.once("SIGINT", () => {
    void close().then(() => process.exit(0)).catch(() => process.exit(1));
  });
}

main().catch((error) => {
  console.error(`Isolated HTTP server failed: ${error instanceof Error ? error.message : "unknown error"}`);
  process.exitCode = 1;
});
