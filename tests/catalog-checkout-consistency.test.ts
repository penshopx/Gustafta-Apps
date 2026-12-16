import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PLAN_CONFIGS } from "../shared/feature-plans";
import { HOSTING_PERIODS } from "../shared/hosting-pricing";
import { PLATFORM_PLAN_MARKETING_LIMITS, platformPlanQuotaIssue } from "../shared/platform-plan-marketing";
import { hostingCheckoutIssue, platformPlanCheckoutIssue } from "../server/lib/checkout-safety";
import { subscriptionPlans } from "../server/lib/scalev";

const routes = readFileSync(fileURLToPath(new URL("../server/routes.ts", import.meta.url)), "utf8");

function routeBlock(routeLiteral: string): string {
  const start = routes.indexOf(routeLiteral);
  assert.notEqual(start, -1, `route registration exists: ${routeLiteral}`);
  const next = routes.indexOf("\n    app.", start + routeLiteral.length);
  return routes.slice(start, next === -1 ? start + 8000 : next);
}

test("hosting checkout is held whenever the displayed and charged prices differ", () => {
  const mismatches: string[] = [];
  for (const period of HOSTING_PERIODS) {
    const charged = subscriptionPlans[period.key as keyof typeof subscriptionPlans]?.price;
    const issue = hostingCheckoutIssue(period.key);
    assert.ok(issue, `${period.key} remains held until price and quota parity is restored`);
    if (period.priceNum !== charged) {
      assert.equal(issue.code, "price_mismatch", period.key);
    } else {
      assert.equal(issue.code, "quota_mismatch", period.key);
    }
    if (issue) mismatches.push(period.key);
  }
  assert.deepEqual(mismatches, ["monthly_1", "monthly_3", "monthly_6", "monthly_12"]);
});

test("platform plan checkout is held whenever displayed quota differs from enforced entitlement", () => {
  const mismatches: string[] = [];
  for (const [planKey, marketing] of Object.entries(PLATFORM_PLAN_MARKETING_LIMITS)) {
    const enforced = PLAN_CONFIGS[planKey as keyof typeof PLAN_CONFIGS].maxMessagesPerMonth;
    const issue = platformPlanQuotaIssue(planKey);
    assert.equal(Boolean(issue), marketing.messagesPerMonth !== enforced, planKey);
    assert.equal(
      Boolean(platformPlanCheckoutIssue(planKey)),
      planKey === "enterprise" || Boolean(issue),
      planKey,
    );
    if (issue) {
      assert.equal(issue.displayedQuota, marketing.messagesPerMonth);
      assert.equal(issue.enforcedQuota, enforced);
      mismatches.push(planKey);
    }
  }
  assert.deepEqual(mismatches, ["starter", "profesional", "bisnis"]);
  assert.deepEqual(platformPlanCheckoutIssue("enterprise"), { code: "pricing_unresolved" });
});

test("subscription routes enforce checkout holds before creating or upgrading records", () => {
  const create = routeBlock('app.post("/api/subscriptions/create"');
  const platformGuard = create.indexOf("platformPlanCheckoutIssue(plan)");
  const hostingGuard = create.indexOf("hostingCheckoutIssue(selectedPlan)");
  assert.ok(platformGuard >= 0, "new platform plans use the quota/pricing guard");
  assert.ok(hostingGuard >= 0, "legacy duration plans use the price/quota guard");
  assert.ok(create.indexOf("res.status(409)") > platformGuard);
  assert.ok(create.slice(hostingGuard).indexOf("res.status(409)") >= 0);
  assert.ok(create.indexOf("storage.createSubscription") > platformGuard);
  assert.ok(create.slice(hostingGuard).indexOf("storage.createSubscription") >= 0);

  const upgrade = routeBlock('app.post("/api/subscriptions/upgrade"');
  assert.ok(upgrade.indexOf("platformPlanCheckoutIssue(plan)") >= 0);
  assert.ok(upgrade.indexOf("res.status(409)") > upgrade.indexOf("platformPlanCheckoutIssue(plan)"));
  assert.ok(upgrade.indexOf("storage.createSubscription") > upgrade.indexOf("platformPlanCheckoutIssue(plan)"));

  const plans = routeBlock('app.get("/api/subscriptions/plans"');
  assert.match(plans, /checkoutAvailable:\s*!hostingCheckoutIssue\(key\)/);
});
