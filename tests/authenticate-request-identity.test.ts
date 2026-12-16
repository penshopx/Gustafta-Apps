import { test } from "node:test";
import assert from "node:assert/strict";
import { authenticateRequest } from "../server/replit_integrations/auth/replitAuth";

test("email-session identity stays canonical when an OIDC user is also present", async () => {
  const previousAdminIds = process.env.ADMIN_USER_IDS;
  process.env.ADMIN_USER_IDS = "email-session-test,oidc-session-test";
  try {
    const req: any = {
      session: { emailUser: { id: "email-session-test", email: "user@example.test" } },
      user: { claims: { sub: "oidc-session-test" } },
      isAuthenticated: () => true,
    };

    const result = await authenticateRequest(req);

    assert.deepEqual(result, { ok: true, userId: "email-session-test" });
    assert.equal(req.authenticatedUserId, "email-session-test");
    assert.equal(req.user.claims.sub, "email-session-test");
  } finally {
    if (previousAdminIds === undefined) delete process.env.ADMIN_USER_IDS;
    else process.env.ADMIN_USER_IDS = previousAdminIds;
  }
});

test("OIDC identity is returned in the canonical request field", async () => {
  const previousAdminIds = process.env.ADMIN_USER_IDS;
  process.env.ADMIN_USER_IDS = "oidc-session-test";
  try {
    const req: any = {
      user: { claims: { sub: "oidc-session-test" } },
      isAuthenticated: () => true,
    };

    const result = await authenticateRequest(req);

    assert.deepEqual(result, { ok: true, userId: "oidc-session-test" });
    assert.equal(req.authenticatedUserId, "oidc-session-test");
  } finally {
    if (previousAdminIds === undefined) delete process.env.ADMIN_USER_IDS;
    else process.env.ADMIN_USER_IDS = previousAdminIds;
  }
});
