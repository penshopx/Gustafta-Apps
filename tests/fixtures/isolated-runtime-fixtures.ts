export const ISOLATED_TEST_USERS = {
  owner: "isolated-owner",
  other: "isolated-other",
  admin: "isolated-admin",
  expiredTrial: "isolated-expired-trial",
} as const;

export const ISOLATED_TEST_IDS = {
  ownerAgent: 810001,
  otherAgent: 810002,
  expiredTrialAgent: 810003,
  ownerSubscription: 810001,
  otherSubscription: 810002,
  expiredTrialSubscription: 810003,
} as const;

export const ISOLATED_TEST_MARKERS = {
  ownerSubscription: "SYNTHETIC_OWNER_SUBSCRIPTION_ONLY",
  otherSubscription: "SYNTHETIC_OTHER_SUBSCRIPTION_PRIVATE",
  ownerAnalytics: "SYNTHETIC_OWNER_ANALYTICS_ONLY",
} as const;
