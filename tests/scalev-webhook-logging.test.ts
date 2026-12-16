import { test } from "node:test";
import assert from "node:assert/strict";
import { scalevWebhookLogRecord } from "../server/lib/scalev-webhook-logging";

test("Scalev webhook log records include only allowlisted operational fields", () => {
  const record = scalevWebhookLogRecord({
    event: "payment",
    outcome: "accepted",
    orderId: "buyer@example.com",
    status: "paid",
    variantId: "081234567890",
    productId: "Private Product Name",
    amount: 299000,
    currency: "IDR",
    ...({
      email: "buyer@example.com",
      customerName: "Buyer Name",
      phone: "081234567890",
      address: "Private address",
      accessToken: "secret-token",
      headers: { authorization: "Bearer secret" },
      rawPayload: { private: true },
    } as any),
  } as any);

  assert.deepEqual(Object.keys(record).sort(), [
    "amount", "currency", "event", "outcome", "provider", "status", "timestamp",
  ]);
  const serialized = JSON.stringify(record);
  for (const privateValue of [
    "buyer@example.com", "Buyer Name", "081234567890", "Private address",
    "secret-token", "Bearer secret",
  ]) {
    assert.equal(serialized.includes(privateValue), false);
  }
  assert.equal(record.provider, "scalev");
  assert.equal(record.outcome, "accepted");
});

test("unknown payment status is omitted instead of copied into logs", () => {
  const record = scalevWebhookLogRecord({
    event: "payment",
    outcome: "not_paid",
    status: "buyer@example.com",
  });
  assert.equal("status" in record, false);
});
