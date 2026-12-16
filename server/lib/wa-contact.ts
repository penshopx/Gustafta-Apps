/**
 * WA contact persistence — fresh DB reads and admin handler factory.
 *
 * Extracted from routes.ts so they can be unit/integration tested independently.
 *
 * Every reader uses `loadWaContactFromDb()` so every server instance sees the
 * same DB-backed configuration. Missing or partial rows fail closed.
 *
 * The DB keys are:  system_config.key = "wa_contact_primary" | "wa_contact_secondary"
 */

import { db } from "../db";
import { systemConfig } from "../../shared/schema";
import { inArray } from "drizzle-orm";
import type { RequestHandler } from "express";

/** Read both config rows from DB. Missing, partial, or invalid config returns null. */
export async function loadWaContactFromDb(): Promise<{ primary: string; secondary: string } | null> {
  const rows = await db.select().from(systemConfig)
    .where(inArray(systemConfig.key, ["wa_contact_primary", "wa_contact_secondary"]));
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return resolveWaContactConfig(map["wa_contact_primary"], map["wa_contact_secondary"]);
}

/**
 * Upsert both numbers into system_config.
 * Errors propagate — the caller must return non-2xx on failure.
 */
export async function saveWaContactToDb(primary: string, secondary: string): Promise<void> {
  await db.insert(systemConfig).values({ key: "wa_contact_primary", value: primary })
    .onConflictDoUpdate({ target: systemConfig.key, set: { value: primary, updatedAt: new Date() } });
  await db.insert(systemConfig).values({ key: "wa_contact_secondary", value: secondary })
    .onConflictDoUpdate({ target: systemConfig.key, set: { value: secondary, updatedAt: new Date() } });
}

/**
 * Strip all non-digit characters from a phone-number string.
 * Allows the admin to paste numbers with dashes, spaces, or a leading "+".
 */
export function normalizeContactNumber(raw: string): string {
  return String(raw).replace(/\D/g, "");
}

export function resolveWaContactConfig(primaryValue: unknown, secondaryValue: unknown) {
  const primary = normalizeContactNumber(String(primaryValue ?? ""));
  const secondary = normalizeContactNumber(String(secondaryValue ?? ""));
  if (!/^\d{8,20}$/.test(primary) || !/^\d{8,20}$/.test(secondary)) return null;
  return { primary, secondary };
}

/**
 * Factory for the POST /api/admin/contact Express handler.
 *
 * Accepts a `save` callback so tests can inject a stub without hitting the DB.
 * Production code passes `saveWaContactToDb`.
 */
export function makeAdminContactHandler(
  save: (primary: string, secondary: string) => Promise<void> = saveWaContactToDb,
): RequestHandler {
  return async (req: any, res: any) => {
    const { primary, secondary } = req.body as { primary?: string; secondary?: string };
    if (!primary || !secondary) {
      return res.status(400).json({ error: "primary and secondary required" });
    }
    const cleanPrimary = normalizeContactNumber(primary);
    const cleanSecondary = normalizeContactNumber(secondary);
    if (!/^\d{8,20}$/.test(cleanPrimary) || !/^\d{8,20}$/.test(cleanSecondary)) {
      return res.status(400).json({ error: "Nomor tidak valid (minimal 8 digit)" });
    }
    try {
      await save(cleanPrimary, cleanSecondary);
    } catch (err: any) {
      console.error("[admin/contact] DB write failed.");
      return res.status(500).json({ error: "Gagal menyimpan nomor ke database. Coba lagi." });
    }
    return res.json({ ok: true, primary: cleanPrimary, secondary: cleanSecondary });
  };
}
