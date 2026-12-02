import test from "node:test";
import assert from "node:assert/strict";
import { wizardPayloadSchema } from "../server/ai-builder-wizard-routes";

const validPayload = {
  domain: {
    name: "SBU dan Sertifikasi",
    voicePrompt: "Berikan panduan konstruksi yang jelas dan bertanggung jawab.",
    finalRule1: "Jangan mengarang dasar regulasi.",
    finalRule2: "Tandai informasi yang perlu diverifikasi.",
    finalRule3: "Jaga data pengguna tetap privat.",
  },
  module: {
    name: "Kesiapan SBU",
    description: "Membantu pengguna memeriksa persyaratan dan menyusun langkah.",
    goal: "Pengguna memahami dokumen yang masih perlu dilengkapi.",
  },
  agent: {
    name: "Pendamping SBU",
    persona: "Spesialis yang teliti, jelas, dan tidak mengklaim kepastian tanpa bukti.",
    systemPrompt: "Bantu pengguna memahami persyaratan SBU dan selalu nyatakan sumber serta batas informasi.",
    mode: "standalone" as const,
    isOrchestrator: false,
  },
  tools: [{
    key: "checklist",
    name: "Daftar Periksa",
    description: "Menyusun daftar persyaratan.",
    type: "checklist",
    category: "generator",
    icon: "check",
    config: {},
  }],
  allowedToolKeys: ["checklist"],
};

test("AI Builder wizard accepts a complete standalone design with an allowed tool", () => {
  const result = wizardPayloadSchema.safeParse(validPayload);
  assert.equal(result.success, true);
});

test("AI Builder wizard rejects tool permissions outside the module Tool Pool", () => {
  const result = wizardPayloadSchema.safeParse({
    ...validPayload,
    allowedToolKeys: ["not-in-the-pool"],
  });
  assert.equal(result.success, false);
});

test("AI Builder wizard requires suite mode for an orchestrator", () => {
  const result = wizardPayloadSchema.safeParse({
    ...validPayload,
    agent: { ...validPayload.agent, isOrchestrator: true },
  });
  assert.equal(result.success, false);
});
