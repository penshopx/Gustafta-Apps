/**
 * Marketing limits displayed for platform subscriptions.
 * Keep separate from enforced entitlements until the owner reconciles them.
 */
import { PLAN_CONFIGS, type PlanTier } from "./feature-plans";

export const PLATFORM_PLAN_MARKETING_LIMITS = {
  starter: {
    messagesPerMonth: 1000,
  },
  profesional: {
    messagesPerMonth: 5000,
  },
  bisnis: {
    messagesPerMonth: 20000,
  },
  enterprise: {
    messagesPerMonth: -1,
  },
} as const;

export function platformPlanQuotaIssue(planKey: string) {
  const marketingLimit = PLATFORM_PLAN_MARKETING_LIMITS[planKey as keyof typeof PLATFORM_PLAN_MARKETING_LIMITS];
  const planConfig = PLAN_CONFIGS[planKey as PlanTier];
  if (!marketingLimit || !planConfig) return null;
  if (marketingLimit.messagesPerMonth === planConfig.maxMessagesPerMonth) return null;
  return {
    code: "quota_mismatch" as const,
    displayedQuota: marketingLimit.messagesPerMonth,
    enforcedQuota: planConfig.maxMessagesPerMonth,
  };
}

export function platformPlanQuotaLabel(planKey: string): string {
  const issue = platformPlanQuotaIssue(planKey);
  if (issue) return "Kuota pesan menunggu konfirmasi";
  const limit = PLATFORM_PLAN_MARKETING_LIMITS[planKey as keyof typeof PLATFORM_PLAN_MARKETING_LIMITS];
  if (!limit || limit.messagesPerMonth < 0) return "Pesan tanpa batas";
  return `${limit.messagesPerMonth.toLocaleString("id-ID")} pesan AI / bulan`;
}
