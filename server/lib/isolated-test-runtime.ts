type Queryable = {
  query: (sql: string, values?: unknown[]) => Promise<{
    rows: Array<Record<string, unknown>>;
    rowCount: number | null;
  }>;
};

export function isIsolatedHttpTestRuntime(): boolean {
  return process.env.NODE_ENV === "test" &&
    (process.env.ISOLATED_HTTP_TEST === "1" ||
      process.env.ISOLATED_FULL_BOOT_TEST === "1");
}

export function isIsolatedFullBootTestRuntime(): boolean {
  return process.env.NODE_ENV === "test" &&
    process.env.ISOLATED_FULL_BOOT_TEST === "1";
}

export function isIsolatedFullBootPrepareRuntime(): boolean {
  return isIsolatedFullBootTestRuntime() &&
    process.env.ISOLATED_FULL_BOOT_PREPARE === "1";
}

export function shouldApplyStartupMutations(): boolean {
  if (process.env.NODE_ENV === "production") return true;
  return isIsolatedFullBootTestRuntime() &&
    process.env.ISOLATED_FULL_BOOT_APPLY === "1";
}

export function shouldStartBackgroundWorkers(): boolean {
  if (isIsolatedFullBootTestRuntime()) return false;
  if (process.env.NODE_ENV === "production") return true;
  return process.env.NODE_ENV === "development" &&
    process.env.GUSTAFTA_START_BACKGROUND_WORKERS === "1";
}

export async function assertIsolatedFullBootDatabase(
  databaseUrl: string | undefined,
  testDatabaseUrl: string | undefined,
  pooledDatabaseUrl: string | undefined,
  db: Queryable,
): Promise<void> {
  if (!isIsolatedFullBootTestRuntime()) {
    throw new Error("Isolated full-boot database guard used outside test mode");
  }
  if (!databaseUrl || !testDatabaseUrl || databaseUrl !== testDatabaseUrl || pooledDatabaseUrl) {
    throw new Error("Isolated full boot requires one unpooled local database URL");
  }

  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error("Isolated full boot database URL is invalid");
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  const databaseName = decodeURIComponent(parsed.pathname.slice(1));
  if (
    !["127.0.0.1", "localhost", "::1"].includes(host) ||
    !databaseName.endsWith("_integration_test")
  ) {
    throw new Error("Isolated full boot requires a local disposable integration database");
  }

  const identity = await db.query("SELECT current_database() AS name");
  if (identity.rows[0]?.name !== databaseName) {
    throw new Error("Isolated full boot database identity mismatch");
  }
  let marker: Awaited<ReturnType<Queryable["query"]>>;
  try {
    marker = await db.query(
      `SELECT marker FROM public.integration_test_isolation_guard
       WHERE marker = $1`,
      ["dedicated-disposable-integration-database"],
    );
  } catch {
    throw new Error("Isolated full boot disposable marker is missing or unreadable");
  }
  if (marker.rowCount !== 1) {
    throw new Error("Isolated full boot disposable marker is missing");
  }
}
