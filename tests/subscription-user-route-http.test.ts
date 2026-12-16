import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { Server } from "node:http";
import { registerSubscriptionUserRoute } from "../server/lib/subscription-user-route";

const OWNER_ID = "subscription-owner";
const OTHER_ID = "subscription-other";
const ADMIN_ID = "subscription-admin";
const subscriptions = new Map([
  [OWNER_ID, { userId: OWNER_ID, plan: "starter", privateMarker: "owner-only" }],
  [OTHER_ID, { userId: OTHER_ID, plan: "bisnis", privateMarker: "other-only" }],
]);

const app = express();
app.use((req: any, res: any, next: any) => {
  const userId = req.headers["x-test-user"];
  if (!userId) return next();
  req.authenticatedUserId = String(userId);
  next();
});

registerSubscriptionUserRoute(app, {
  authenticate: (req: any, res: any, next: any) => {
    if (!req.authenticatedUserId) return res.status(401).json({ error: "Unauthorized" });
    next();
  },
  getAuthenticatedUserId: (req) => String(req.authenticatedUserId || ""),
  getDbRole: async (_req, userId) => userId === ADMIN_ID ? "admin" : "user",
  getActiveSubscription: async (userId) => subscriptions.get(userId),
});

let server: Server;
let baseUrl = "";

before(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Test server did not bind a TCP port");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

async function request(targetUserId: string, actorId?: string) {
  return fetch(`${baseUrl}/api/subscriptions/user/${targetUserId}`, {
    headers: actorId ? { "x-test-user": actorId } : {},
  });
}

test("user subscription route rejects unauthenticated requests", async () => {
  const response = await request(OWNER_ID);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "Unauthorized" });
});

test("subscription owner can read their own record", async () => {
  const response = await request(OWNER_ID, OWNER_ID);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), subscriptions.get(OWNER_ID));
});

test("another user is denied without receiving subscription data", async () => {
  const response = await request(OWNER_ID, OTHER_ID);
  assert.equal(response.status, 403);
  const body = await response.text();
  assert.equal(body.includes("owner-only"), false);
  assert.deepEqual(JSON.parse(body), { error: "Forbidden" });
});

test("admin may read another user's subscription through this read-only admin path", async () => {
  const response = await request(OWNER_ID, ADMIN_ID);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), subscriptions.get(OWNER_ID));
});
