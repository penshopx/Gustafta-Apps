import pg from "pg";
import { proveTestDatabase } from "../tests/test-database";
import {
  ISOLATED_TEST_IDS,
  ISOLATED_TEST_MARKERS,
  ISOLATED_TEST_USERS,
} from "../tests/fixtures/isolated-runtime-fixtures";

async function main() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is required");
  await proveTestDatabase(url, []);

  const pool = new pg.Pool({ connectionString: url, max: 1 });
  const client = await pool.connect();
  try {
    const counts = await client.query(`
      SELECT
        (SELECT count(*)::int FROM users) AS users,
        (SELECT count(*)::int FROM agents) AS agents,
        (SELECT count(*)::int FROM subscriptions_new) AS subscriptions,
        (SELECT count(*)::int FROM analytics) AS analytics
    `);
    if (Object.values(counts.rows[0]).some((count) => Number(count) !== 0)) {
      throw new Error("Fresh isolated test schema contains unexpected records");
    }

    await client.query("BEGIN");
    for (const [id, role] of [
      [ISOLATED_TEST_USERS.owner, "user"],
      [ISOLATED_TEST_USERS.other, "user"],
      [ISOLATED_TEST_USERS.admin, "superadmin"],
      [ISOLATED_TEST_USERS.expiredTrial, "user"],
    ]) {
      await client.query(
        `INSERT INTO users (id, email, role, is_active, first_name, auth_provider)
         VALUES ($1, $2, $3, true, 'Synthetic', 'isolated-test')`,
        [id, `${id}@example.invalid`, role],
      );
    }

    for (const agent of [
      { id: ISOLATED_TEST_IDS.ownerAgent, userId: ISOLATED_TEST_USERS.owner, name: "Synthetic owner agent" },
      { id: ISOLATED_TEST_IDS.otherAgent, userId: ISOLATED_TEST_USERS.other, name: "Synthetic other agent" },
      { id: ISOLATED_TEST_IDS.expiredTrialAgent, userId: ISOLATED_TEST_USERS.expiredTrial, name: "Synthetic trial agent" },
    ]) {
      await client.query(
        `INSERT INTO agents (id, user_id, name, slug, system_prompt, is_public, is_enabled)
         VALUES ($1, $2, $3, $4, 'Synthetic test fixture only', false, true)`,
        [agent.id, agent.userId, agent.name, `isolated-${agent.id}`],
      );
    }

    const now = Date.now();
    const future = new Date(now + 7 * 24 * 60 * 60 * 1000);
    const past = new Date(now - 24 * 60 * 60 * 1000);
    for (const subscription of [
      {
        id: ISOLATED_TEST_IDS.ownerSubscription,
        userId: ISOLATED_TEST_USERS.owner,
        plan: "starter",
        orderId: ISOLATED_TEST_MARKERS.ownerSubscription,
        endDate: future,
      },
      {
        id: ISOLATED_TEST_IDS.otherSubscription,
        userId: ISOLATED_TEST_USERS.other,
        plan: "starter",
        orderId: ISOLATED_TEST_MARKERS.otherSubscription,
        endDate: future,
      },
      {
        id: ISOLATED_TEST_IDS.expiredTrialSubscription,
        userId: ISOLATED_TEST_USERS.expiredTrial,
        plan: "free_trial",
        orderId: "SYNTHETIC_EXPIRED_TRIAL_ONLY",
        endDate: past,
      },
    ]) {
      await client.query(
        `INSERT INTO subscriptions_new (id, user_id, plan, status, order_id, start_date, end_date)
         VALUES ($1, $2, $3, 'active', $4, $5, $6)`,
        [subscription.id, subscription.userId, subscription.plan, subscription.orderId, new Date(now - 30 * 86400000), subscription.endDate],
      );
    }
    await client.query(
      `INSERT INTO analytics (id, agent_id, event_type, metadata)
       VALUES ($1, $2, 'message', $3::jsonb)`,
      [
        ISOLATED_TEST_IDS.ownerAgent,
        ISOLATED_TEST_IDS.ownerAgent,
        JSON.stringify({ fixture: ISOLATED_TEST_MARKERS.ownerAnalytics }),
      ],
    );
    await client.query("COMMIT");
    console.log("Inserted only the fixed synthetic isolated-runtime fixtures.");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(() => {
  console.error("Synthetic isolated-runtime seed failed; no connection details were logged.");
  process.exitCode = 1;
});
