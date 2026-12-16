import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import {
  ISOLATED_TEST_IDS,
  ISOLATED_TEST_MARKERS,
  ISOLATED_TEST_USERS,
} from "./fixtures/isolated-runtime-fixtures";

const baseUrl = process.env.ISOLATED_HTTP_BASE_URL;
const dbUrl = process.env.TEST_DATABASE_URL;
if (!baseUrl || !dbUrl) throw new Error("The isolated HTTP runner must provide local test endpoints");

const pool = new pg.Pool({ connectionString: dbUrl, max: 1, connectionTimeoutMillis: 3000 });

before(async () => {
  const isFullBootServer = process.env.ISOLATED_FULL_BOOT_TEST === "1";
  const health = await fetch(
    `${baseUrl}${isFullBootServer ? "/health" : "/__isolated_test_health"}`,
  );
  assert.equal(health.status, 200);
  assert.deepEqual(
    await health.json(),
    isFullBootServer ? { status: "ok" } : { ready: true, isolated: true },
  );
  const identity = await pool.query("SELECT current_database() AS name");
  assert.equal(identity.rows[0]?.name, new URL(dbUrl).pathname.slice(1));
  const marker = await pool.query(
    `SELECT marker FROM public.integration_test_isolation_guard
     WHERE marker = $1`,
    ["dedicated-disposable-integration-database"],
  );
  assert.equal(marker.rowCount, 1);
});

after(async () => {
  await pool.end();
});

async function request(
  path: string,
  actor?: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (actor) headers.set("x-isolated-test-user", actor);
  if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  return fetch(`${baseUrl}${path}`, { ...init, headers });
}

test("anonymous subscription and analytics requests return no protected data", async () => {
  const subscription = await request(`/api/subscriptions/user/${ISOLATED_TEST_USERS.owner}`);
  assert.equal(subscription.status, 401);
  assert.equal((await subscription.text()).includes(ISOLATED_TEST_MARKERS.ownerSubscription), false);

  const analytics = await request(`/api/analytics/${ISOLATED_TEST_IDS.ownerAgent}`);
  assert.equal(analytics.status, 401);
  assert.equal((await analytics.text()).includes(ISOLATED_TEST_MARKERS.ownerAnalytics), false);

  const summary = await request(`/api/analytics/${ISOLATED_TEST_IDS.ownerAgent}/summary`);
  assert.equal(summary.status, 401);
});

test("isolated server process rejects all non-loopback fetches", async () => {
  await assert.rejects(
    fetch("https://api.scalev.example.invalid/never-sent"),
    /blocked outbound fetch/,
  );
});

test("subscription routes allow the owner, deny another user, and permit admin read access", async () => {
  const own = await request(`/api/subscriptions/user/${ISOLATED_TEST_USERS.owner}`, ISOLATED_TEST_USERS.owner);
  assert.equal(own.status, 200);
  assert.equal((await own.json()).orderId, ISOLATED_TEST_MARKERS.ownerSubscription);

  const tamperedUser = await request(`/api/subscriptions/user/${ISOLATED_TEST_USERS.other}`, ISOLATED_TEST_USERS.owner);
  assert.equal(tamperedUser.status, 403);
  assert.equal((await tamperedUser.text()).includes(ISOLATED_TEST_MARKERS.otherSubscription), false);

  const adminRead = await request(`/api/subscriptions/user/${ISOLATED_TEST_USERS.other}`, ISOLATED_TEST_USERS.admin);
  assert.equal(adminRead.status, 200);
  assert.equal((await adminRead.json()).orderId, ISOLATED_TEST_MARKERS.otherSubscription);
});

test("analytics routes allow the owner/admin and reject a tampered agent ID", async () => {
  const ownerRead = await request(`/api/analytics/${ISOLATED_TEST_IDS.ownerAgent}`, ISOLATED_TEST_USERS.owner);
  assert.equal(ownerRead.status, 200);
  assert.equal(JSON.stringify(await ownerRead.json()).includes(ISOLATED_TEST_MARKERS.ownerAnalytics), true);

  const ownerSummary = await request(
    `/api/analytics/${ISOLATED_TEST_IDS.ownerAgent}/summary`,
    ISOLATED_TEST_USERS.owner,
  );
  assert.equal(ownerSummary.status, 200);

  const otherAgent = await request(`/api/analytics/${ISOLATED_TEST_IDS.otherAgent}`, ISOLATED_TEST_USERS.owner);
  assert.equal(otherAgent.status, 403);
  assert.equal((await otherAgent.text()).includes(ISOLATED_TEST_MARKERS.ownerAnalytics), false);

  const adminRead = await request(`/api/analytics/${ISOLATED_TEST_IDS.otherAgent}`, ISOLATED_TEST_USERS.admin);
  assert.equal(adminRead.status, 200);
});

test("admin role remains separate from Enterprise subscription and keeps admin routes", async () => {
  const adminMe = await request("/api/admin/me", ISOLATED_TEST_USERS.admin);
  assert.equal(adminMe.status, 200);
  const adminInfo = await adminMe.json();
  assert.equal(adminInfo.isAdmin, true);
  assert.equal(adminInfo.isSuperAdmin, true);

  const adminPlan = await request("/api/subscriptions/my", ISOLATED_TEST_USERS.admin);
  assert.equal(adminPlan.status, 200);
  const planInfo = await adminPlan.json();
  assert.equal(planInfo.plan, null);
  assert.equal(planInfo.status, "admin_access");

  const nonAdmin = await request("/api/admin/me", ISOLATED_TEST_USERS.other);
  assert.equal(nonAdmin.status, 200);
  assert.equal((await nonAdmin.json()).isAdmin, false);
});

test("server startup does not expire synthetic subscriptions; dry-run is read-only and explicit expiry works", {
  skip: process.env.ISOLATED_FULL_BOOT_TEST === "1" &&
    process.env.ISOLATED_RUN_EXPIRY_TEST !== "1",
}, async () => {
  const before = await pool.query(
    `SELECT s.status, a.is_enabled
     FROM subscriptions_new s
     JOIN agents a ON a.user_id = s.user_id
     WHERE s.id = $1 AND a.id = $2`,
    [ISOLATED_TEST_IDS.expiredTrialSubscription, ISOLATED_TEST_IDS.expiredTrialAgent],
  );
  assert.deepEqual(before.rows[0], { status: "active", is_enabled: true });

  const anonymousPreview = await request("/api/subscriptions/expire-check?dryRun=true", undefined, {
    method: "POST",
  });
  assert.equal(anonymousPreview.status, 401);
  const userPreview = await request("/api/subscriptions/expire-check?dryRun=true", ISOLATED_TEST_USERS.other, {
    method: "POST",
  });
  assert.equal(userPreview.status, 403);

  const previewResponse = await request("/api/subscriptions/expire-check?dryRun=true", ISOLATED_TEST_USERS.admin, {
    method: "POST",
  });
  assert.equal(previewResponse.status, 200);
  const preview = await previewResponse.json();
  assert.equal(preview.dryRun, true);
  assert.equal(preview.expiredCount, 1);
  assert.deepEqual(preview.subscriptionIds, [String(ISOLATED_TEST_IDS.expiredTrialSubscription)]);
  assert.deepEqual(preview.agentIdsToDisable, [String(ISOLATED_TEST_IDS.expiredTrialAgent)]);

  const afterPreview = await pool.query(
    `SELECT s.status, a.is_enabled
     FROM subscriptions_new s
     JOIN agents a ON a.user_id = s.user_id
     WHERE s.id = $1 AND a.id = $2`,
    [ISOLATED_TEST_IDS.expiredTrialSubscription, ISOLATED_TEST_IDS.expiredTrialAgent],
  );
  assert.deepEqual(afterPreview.rows[0], { status: "active", is_enabled: true });

  const explicitRun = await request("/api/subscriptions/expire-check", ISOLATED_TEST_USERS.admin, {
    method: "POST",
  });
  const explicitRunBody = await explicitRun.text();
  assert.equal(explicitRun.status, 200, explicitRunBody);
  assert.equal(JSON.parse(explicitRunBody).expiredCount, 1);

  const afterExplicitRun = await pool.query(
    `SELECT s.status, a.is_enabled
     FROM subscriptions_new s
     JOIN agents a ON a.user_id = s.user_id
     WHERE s.id = $1 AND a.id = $2`,
    [ISOLATED_TEST_IDS.expiredTrialSubscription, ISOLATED_TEST_IDS.expiredTrialAgent],
  );
  assert.deepEqual(afterExplicitRun.rows[0], { status: "expired", is_enabled: false });
});
