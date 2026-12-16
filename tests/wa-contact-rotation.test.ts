import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import type { Server } from "node:http";
import {
  makeAdminContactHandler,
  normalizeContactNumber,
  resolveWaContactConfig,
} from "../server/lib/wa-contact";
import { buildOrderCta } from "../server/catalog-api";

const VALID_PRIMARY = "6281100000001";
const VALID_SECONDARY = "6282200000001";

test("contact configuration requires both valid DB values", () => {
  assert.deepEqual(resolveWaContactConfig(VALID_PRIMARY, VALID_SECONDARY), {
    primary: VALID_PRIMARY,
    secondary: VALID_SECONDARY,
  });
  assert.equal(resolveWaContactConfig(VALID_PRIMARY, ""), null);
  assert.equal(resolveWaContactConfig("", VALID_SECONDARY), null);
  assert.equal(resolveWaContactConfig("1234", VALID_SECONDARY), null);
  assert.equal(resolveWaContactConfig("1".repeat(21), VALID_SECONDARY), null);
  assert.equal(resolveWaContactConfig(null, null), null);
});

test("contact normalization strips formatting without supplying a fallback", () => {
  assert.equal(normalizeContactNumber("+62 811-0000-0001"), VALID_PRIMARY);
  assert.equal(resolveWaContactConfig(undefined, undefined), null);
});

test("catalog package CTA is absent until a configured contact is provided", () => {
  const pkg = {
    name: "Paket Tender — Profesional",
    packageId: "PKG-TENDER-PRO",
    version: 7,
    price: 12_500_000,
    durationValue: 6,
    durationUnit: "MONTH",
  };
  assert.equal(buildOrderCta(pkg, null), null);

  const cta = buildOrderCta(pkg, { primary: VALID_PRIMARY, secondary: VALID_SECONDARY });
  assert.ok(cta);
  assert.equal(cta.wa_number, VALID_PRIMARY);
  assert.equal(new URL(cta.url).pathname, `/${VALID_PRIMARY}`);
  assert.equal(new URL(cta.url).searchParams.get("text"), cta.message);
  assert.match(cta.message, /ID Paket: PKG-TENDER-PRO/);
});

test("admin contact handler saves only validated normalized values", async () => {
  const saved: string[][] = [];
  const app = express();
  app.use(express.json());
  app.post("/contact", makeAdminContactHandler(async (primary, secondary) => {
    saved.push([primary, secondary]);
  }));

  let server: Server | undefined;
  const port = await new Promise<number>((resolve) => {
    server = createServer(app).listen(0, "127.0.0.1", () => {
      resolve((server!.address() as any).port);
    });
  });

  try {
    const valid = await fetch(`http://127.0.0.1:${port}/contact`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ primary: "+62 811-0000-0001", secondary: "62 822 0000 0001" }),
    });
    assert.equal(valid.status, 200);
    assert.deepEqual(saved, [[VALID_PRIMARY, VALID_SECONDARY]]);

    const invalid = await fetch(`http://127.0.0.1:${port}/contact`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ primary: "1234", secondary: VALID_SECONDARY }),
    });
    assert.equal(invalid.status, 400);
    assert.equal(saved.length, 1);

    const tooLong = await fetch(`http://127.0.0.1:${port}/contact`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ primary: "1".repeat(21), secondary: VALID_SECONDARY }),
    });
    assert.equal(tooLong.status, 400);
    assert.equal(saved.length, 1);
  } finally {
    await new Promise<void>((resolve, reject) => {
      if (!server) return resolve();
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
