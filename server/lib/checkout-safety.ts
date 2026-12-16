import { HOSTING_MARKETING_MESSAGE_QUOTA, HOSTING_PERIODS } from "@shared/hosting-pricing";
import { platformPlanQuotaIssue } from "@shared/platform-plan-marketing";
import { LEGACY_PLAN_MAP, PLAN_CONFIGS } from "@shared/feature-plans";
import { subscriptionPlans } from "./scalev";

export type CheckoutIssue =
  | { code: "price_mismatch"; displayedAmount: number; serverAmount: number }
  | { code: "quota_mismatch"; displayedQuota: number; enforcedQuota: number }
  | { code: "pricing_unresolved" };

export function hostingCheckoutIssue(planKey: string): CheckoutIssue | null {
  const displayed = HOSTING_PERIODS.find((period) => period.key === planKey);
  const serverPlan = subscriptionPlans[planKey as keyof typeof subscriptionPlans];
  if (!displayed || !serverPlan || planKey === "free_trial") return null;
  if (displayed.priceNum !== serverPlan.price) {
    return {
      code: "price_mismatch",
      displayedAmount: displayed.priceNum,
      serverAmount: serverPlan.price,
    };
  }

  // These legacy checkout keys resolve to platform tiers. Until the owner
  // separates the two entitlements, both the hosting quota and tier marketing
  // quota must agree with the actual enforced message limit.
  const mappedTier = LEGACY_PLAN_MAP[planKey];
  const tierQuotaIssue = mappedTier ? platformPlanQuotaIssue(mappedTier) : null;
  if (tierQuotaIssue) return tierQuotaIssue;
  const enforcedQuota = mappedTier ? PLAN_CONFIGS[mappedTier].maxMessagesPerMonth : undefined;
  if (enforcedQuota !== undefined && HOSTING_MARKETING_MESSAGE_QUOTA !== enforcedQuota) {
    return {
      code: "quota_mismatch",
      displayedQuota: HOSTING_MARKETING_MESSAGE_QUOTA,
      enforcedQuota,
    };
  }
  return null;
}

export function platformPlanCheckoutIssue(planKey: string): CheckoutIssue | null {
  if (planKey === "enterprise") return { code: "pricing_unresolved" };
  return platformPlanQuotaIssue(planKey);
}
