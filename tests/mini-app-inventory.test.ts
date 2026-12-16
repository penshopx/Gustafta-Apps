import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Mini Apps type and AI-run inventory stays explicit", async () => {
  const [schema, panel] = await Promise.all([
    readFile(new URL("../shared/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../client/src/components/panels/mini-apps-panel.tsx", import.meta.url), "utf8"),
  ]);
  const schemaBlock = schema.match(/export const miniAppTypeSchema = z\.enum\(\[([\s\S]*?)\]\);/)?.[1];
  const aiBlock = panel.match(/const AI_MINI_APP_TYPES: MiniAppType\[\] = \[([^\]]*)\]/)?.[1];
  assert.ok(schemaBlock, "miniAppTypeSchema is present");
  assert.ok(aiBlock, "AI_MINI_APP_TYPES is present");
  const types = [...schemaBlock.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  const aiTypes = [...aiBlock.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  assert.equal(types.length, 46);
  assert.equal(new Set(types).size, types.length, "schema types are unique");
  assert.equal(aiTypes.length, 38);
  assert.equal(new Set(aiTypes).size, aiTypes.length, "AI-run types are unique");
  assert.ok(aiTypes.every((type) => types.includes(type)), "AI-run types are part of the schema");
  assert.equal(types.length - aiTypes.length, 8, "remaining types use the basic flow");
});
