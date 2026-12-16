import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isIsolatedFullBootTestRuntime,
  isIsolatedFullBootPrepareRuntime,
  shouldApplyStartupMutations,
  shouldStartBackgroundWorkers,
} from "../server/lib/isolated-test-runtime";

const envKeys = [
  "NODE_ENV",
  "ISOLATED_FULL_BOOT_TEST",
  "ISOLATED_FULL_BOOT_PREPARE",
  "ISOLATED_FULL_BOOT_APPLY",
  "GUSTAFTA_START_BACKGROUND_WORKERS",
] as const;
const original = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

test.after(() => {
  for (const key of envKeys) {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  }
});

test("development startup does not apply database mutations or start workers by default", () => {
  process.env.NODE_ENV = "development";
  delete process.env.ISOLATED_FULL_BOOT_TEST;
  delete process.env.ISOLATED_FULL_BOOT_PREPARE;
  delete process.env.ISOLATED_FULL_BOOT_APPLY;
  delete process.env.GUSTAFTA_START_BACKGROUND_WORKERS;
  assert.equal(shouldApplyStartupMutations(), false);
  assert.equal(shouldStartBackgroundWorkers(), false);
  process.env.GUSTAFTA_START_BACKGROUND_WORKERS = "1";
  assert.equal(shouldStartBackgroundWorkers(), true);
  delete process.env.GUSTAFTA_START_BACKGROUND_WORKERS;
});

test("only explicit isolated full-boot apply enables test startup mutations", () => {
  process.env.NODE_ENV = "test";
  process.env.ISOLATED_FULL_BOOT_TEST = "1";
  delete process.env.ISOLATED_FULL_BOOT_PREPARE;
  delete process.env.ISOLATED_FULL_BOOT_APPLY;
  assert.equal(isIsolatedFullBootTestRuntime(), true);
  assert.equal(isIsolatedFullBootPrepareRuntime(), false);
  assert.equal(shouldApplyStartupMutations(), false);
  process.env.ISOLATED_FULL_BOOT_PREPARE = "1";
  process.env.ISOLATED_FULL_BOOT_APPLY = "1";
  assert.equal(isIsolatedFullBootPrepareRuntime(), true);
  assert.equal(shouldApplyStartupMutations(), true);
  assert.equal(shouldStartBackgroundWorkers(), false);
});

test("production mutation and worker defaults remain unchanged", () => {
  process.env.NODE_ENV = "production";
  delete process.env.ISOLATED_FULL_BOOT_TEST;
  delete process.env.ISOLATED_FULL_BOOT_PREPARE;
  delete process.env.ISOLATED_FULL_BOOT_APPLY;
  assert.equal(shouldApplyStartupMutations(), true);
  assert.equal(shouldStartBackgroundWorkers(), true);
});
