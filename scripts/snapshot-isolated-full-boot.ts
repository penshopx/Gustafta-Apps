import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import pg from "pg";
import {
  assertIsolatedFullBootDatabase,
} from "../server/lib/isolated-test-runtime";
import { ISOLATED_TEST_IDS } from "../tests/fixtures/isolated-runtime-fixtures";

async function main() {
  const url = process.env.TEST_DATABASE_URL;
  const snapshotFile = process.env.ISOLATED_SNAPSHOT_FILE;
  if (!url || !snapshotFile) throw new Error("Snapshot URL and output file are required");

  const pool = new pg.Pool({ connectionString: url, max: 8, connectionTimeoutMillis: 3000 });
  try {
    await assertIsolatedFullBootDatabase(
      process.env.DATABASE_URL,
      url,
      process.env.DATABASE_URL_POOLED,
      pool,
    );
    const tableResult = await pool.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
         AND table_name <> 'integration_test_isolation_guard'
       ORDER BY table_name`,
    );
    const counts = await Promise.all(tableResult.rows.map(async ({ table_name }) => {
      const escaped = table_name.replaceAll('"', '""');
      const result = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM public."${escaped}"`,
      );
      return [table_name, result.rows[0]?.count ?? "0"] as const;
    }));
    const countByTable = new Map(counts);
    const subscriptions = await pool.query(
      `SELECT id::text AS id, user_id, status, plan
       FROM subscriptions_new
       WHERE id = ANY($1::int[])
       ORDER BY id`,
      [[
        ISOLATED_TEST_IDS.ownerSubscription,
        ISOLATED_TEST_IDS.otherSubscription,
        ISOLATED_TEST_IDS.expiredTrialSubscription,
      ]],
    );
    const agents = await pool.query(
      `SELECT id, user_id, is_enabled, is_public
       FROM agents
       WHERE id = ANY($1::int[])
       ORDER BY id`,
      [[
        ISOLATED_TEST_IDS.ownerAgent,
        ISOLATED_TEST_IDS.otherAgent,
        ISOLATED_TEST_IDS.expiredTrialAgent,
      ]],
    );
    const snapshot = {
      counts,
      syntheticSubscriptions: subscriptions.rows,
      syntheticAgents: agents.rows,
    };
    const serialized = JSON.stringify(snapshot);
    const hash = createHash("sha256").update(serialized).digest("hex");
    await writeFile(
      snapshotFile,
      JSON.stringify({ hash, snapshot }, null, 2),
      { mode: 0o600 },
    );
    console.log(
      `Snapshot hash=${hash}; tables=${counts.length}; ` +
      `syntheticSubscriptions=${subscriptions.rowCount}; syntheticAgents=${agents.rowCount}`,
    );
    const relevantTables = [
      "users",
      "agents",
      "subscriptions_new",
      "analytics",
      "store_products",
      "product_registry",
      "product_entitlements",
      "digital_product_files",
      "knowledge_bases",
      "knowledge_chunks",
      "sbu_skk_tutor_sources",
      "store_orders",
    ];
    const relevantCounts = relevantTables
      .filter((table) => countByTable.has(table))
      .map((table) => `${table}=${countByTable.get(table)}`)
      .join(", ");
    console.log(`Relevant table rows: ${relevantCounts}`);
    for (const row of subscriptions.rows) {
      console.log(`subscription ${row.id}: ${row.status}`);
    }
    for (const row of agents.rows) {
      console.log(`agent ${row.id}: enabled=${row.is_enabled}`);
    }
  } finally {
    await pool.end();
  }
}

main().catch(() => {
  console.error("Isolated full-boot snapshot failed; no connection details logged.");
  process.exitCode = 1;
});
