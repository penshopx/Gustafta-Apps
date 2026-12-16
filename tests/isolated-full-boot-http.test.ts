import assert from "node:assert/strict";
import { test } from "node:test";

const baseUrl = process.env.ISOLATED_HTTP_BASE_URL;
if (!baseUrl) throw new Error("ISOLATED_HTTP_BASE_URL is required");

test("full app exposes health and the public app shell", async () => {
  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: "ok" });

  const home = await fetch(`${baseUrl}/`);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /<div id="root">/i);
});

test("full app treats anonymous auth and admin requests as unauthorized", async () => {
  const auth = await fetch(`${baseUrl}/api/auth/user`);
  assert.equal(auth.status, 401);

  const admin = await fetch(`${baseUrl}/api/admin/me`);
  assert.equal(admin.status, 401);
});

test("full application process blocks non-loopback egress", async () => {
  const response = await fetch(`${baseUrl}/__isolated_full_boot_network_probe`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { blocked: true });
});
