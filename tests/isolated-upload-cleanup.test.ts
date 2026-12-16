import assert from "node:assert/strict";
import { test, after } from "node:test";
import { pool } from "../server/db";
import {
  assertIsolatedFullBootDatabase,
  shouldStartBackgroundWorkers,
} from "../server/lib/isolated-test-runtime";
import {
  reconcileUploadCleanup,
  startUploadCleanup,
} from "../server/lib/ruang-simpan-upload-cleanup";

const syntheticFileId = "f82e0780-f0c0-4ed0-8f8b-733e6cf3f318";
const syntheticUserId = "stage1h-synthetic-owner";
const syntheticStorageKey = "stage1h-synthetic-cleanup-reference";
const originalEnv = {
  nodeEnv: process.env.NODE_ENV,
  isolated: process.env.ISOLATED_FULL_BOOT_TEST,
  workerFlag: process.env.GUSTAFTA_START_BACKGROUND_WORKERS,
};

after(async () => {
  if (originalEnv.nodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalEnv.nodeEnv;
  if (originalEnv.isolated === undefined) delete process.env.ISOLATED_FULL_BOOT_TEST;
  else process.env.ISOLATED_FULL_BOOT_TEST = originalEnv.isolated;
  if (originalEnv.workerFlag === undefined) delete process.env.GUSTAFTA_START_BACKGROUND_WORKERS;
  else process.env.GUSTAFTA_START_BACKGROUND_WORKERS = originalEnv.workerFlag;
  await pool.end();
});

test("upload cleanup is off by default and can process synthetic disposable data explicitly", async () => {
  const databaseUrl = process.env.DATABASE_URL;
  const testDatabaseUrl = process.env.TEST_DATABASE_URL;
  await assertIsolatedFullBootDatabase(
    databaseUrl,
    testDatabaseUrl,
    process.env.DATABASE_URL_POOLED,
    pool,
  );

  process.env.NODE_ENV = "test";
  process.env.ISOLATED_FULL_BOOT_TEST = "1";
  delete process.env.GUSTAFTA_START_BACKGROUND_WORKERS;
  assert.equal(shouldStartBackgroundWorkers(), false);
  let disabledSweepCalls = 0;
  let disabledTimerCalls = 0;
  assert.equal(
    startUploadCleanup({
      sweep: async () => { disabledSweepCalls++; },
      schedule: (() => {
        disabledTimerCalls++;
        return { unref() {} } as unknown as ReturnType<typeof setInterval>;
      }),
    }),
    false,
  );
  assert.equal(disabledSweepCalls, 0);
  assert.equal(disabledTimerCalls, 0);

  try {
    await pool.query(
      `INSERT INTO ruang_simpan_files
         (id, user_id, original_name, mime_type, size_bytes, storage_key, kb_status, kb_chunk_count)
       VALUES ($1, $2, 'Stage 1H synthetic file', 'text/plain', 0, $3, 'pending', 0)
       ON CONFLICT (id) DO UPDATE SET storage_key = EXCLUDED.storage_key`,
      [syntheticFileId, syntheticUserId, syntheticStorageKey],
    );
    await pool.query(
      `INSERT INTO ruang_simpan_upload_cleanup (storage_key, file_id, user_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (storage_key) DO UPDATE SET file_id = EXCLUDED.file_id, user_id = EXCLUDED.user_id`,
      [syntheticStorageKey, syntheticFileId, syntheticUserId],
    );

    await reconcileUploadCleanup(syntheticStorageKey);

    const intent = await pool.query(
      "SELECT storage_key FROM ruang_simpan_upload_cleanup WHERE storage_key = $1",
      [syntheticStorageKey],
    );
    const file = await pool.query(
      "SELECT id FROM ruang_simpan_files WHERE id = $1 AND storage_key = $2",
      [syntheticFileId, syntheticStorageKey],
    );
    assert.equal(intent.rowCount, 0, "the synthetic cleanup intent should be processed");
    assert.equal(file.rowCount, 1, "a still-referenced synthetic file must be retained");

    process.env.NODE_ENV = "development";
    delete process.env.ISOLATED_FULL_BOOT_TEST;
    process.env.GUSTAFTA_START_BACKGROUND_WORKERS = "1";
    assert.equal(shouldStartBackgroundWorkers(), true);
    let scheduledSweep: (() => void) | undefined;
    let enabledSweepCalls = 0;
    assert.equal(
      startUploadCleanup({
        sweep: async () => { enabledSweepCalls++; },
        schedule: ((callback: () => void) => {
          scheduledSweep = callback;
          return { unref() {} } as unknown as ReturnType<typeof setInterval>;
        }) as any,
      }),
      true,
    );
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(enabledSweepCalls, 1, "explicit worker start should run one initial sweep");
    assert.ok(scheduledSweep, "explicit worker start should register its interval");
    scheduledSweep();
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(enabledSweepCalls, 2, "registered cleanup interval should run a later sweep");
  } finally {
    await pool.query("DELETE FROM ruang_simpan_upload_cleanup WHERE storage_key = $1", [syntheticStorageKey]);
    await pool.query("DELETE FROM ruang_simpan_files WHERE id = $1", [syntheticFileId]);
  }
});
