export type ScalevWebhookLog = {
  event: "auth" | "payment" | "processing";
  outcome: "rejected" | "accepted" | "not_paid" | "failed";
  status?: string;
  amount?: number;
  currency?: string;
};

const SAFE_PAYMENT_STATUSES = new Set([
  "pending", "paid", "failed", "cancelled", "canceled", "expired",
  "refunded", "processing", "completed", "unpaid",
]);
const SAFE_OUTCOMES = new Set(["rejected", "accepted", "not_paid", "failed"]);

export function scalevWebhookLogRecord(input: ScalevWebhookLog) {
  const record: Record<string, string | number> = {
    provider: "scalev",
    timestamp: new Date().toISOString(),
    event: input.event,
  };
  const status = typeof input.status === "string" ? input.status.trim().toLowerCase() : "";
  if (SAFE_PAYMENT_STATUSES.has(status)) record.status = status;
  if (SAFE_OUTCOMES.has(input.outcome)) record.outcome = input.outcome;
  if (typeof input.amount === "number" && Number.isFinite(input.amount) && input.amount >= 0) {
    record.amount = input.amount;
  }
  if (typeof input.currency === "string" && /^[A-Z]{3}$/.test(input.currency)) {
    record.currency = input.currency;
  }
  return record;
}

export function logScalevWebhook(input: ScalevWebhookLog): void {
  console.info("[Scalev Webhook]", JSON.stringify(scalevWebhookLogRecord(input)));
}
