import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("public Gustafta OS waits for authenticated state before calling admin status", async () => {
  const source = await readFile("client/src/pages/gustafta-os.tsx", "utf8");
  assert.match(source, /const \{\s*isAuthenticated\s*\}\s*=\s*useAuth\(\)/);
  assert.match(source, /queryKey:\s*\["\/api\/admin\/me"\][\s\S]*?enabled:\s*isAuthenticated/);
});
