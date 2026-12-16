import pg from "pg";
import { assertIsolatedFullBootDatabase } from "../server/lib/isolated-test-runtime";

async function main() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || process.env.NODE_ENV !== "test" || process.env.ISOLATED_FULL_BOOT_TEST !== "1") {
    throw new Error("Guard probe requires isolated full-boot test configuration");
  }

  const pool = new pg.Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 3000 });
  try {
    try {
      await assertIsolatedFullBootDatabase(
        process.env.DATABASE_URL,
        url,
        process.env.DATABASE_URL_POOLED,
        pool,
      );
    } catch (error) {
      if (!(error instanceof Error) || !error.message.includes("disposable marker")) throw error;
      console.log("Unmarked local database rejected before boot.");
      return;
    }
    throw new Error("Guard unexpectedly accepted an unmarked database");
  } finally {
    await pool.end();
  }
}

main().catch(() => {
  console.error("Disposable guard probe failed unexpectedly; details withheld.");
  process.exitCode = 1;
});
