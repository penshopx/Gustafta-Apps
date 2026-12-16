#!/usr/bin/env bash
set -euo pipefail

for bin in initdb pg_ctl createdb node; do
  command -v "$bin" >/dev/null || {
    echo "PostgreSQL lokal (initdb/pg_ctl/createdb) dan Node wajib tersedia." >&2
    exit 1
  }
done

tmpdir=$(mktemp -d /tmp/gustafta-full-boot.XXXXXX)
db_started=0
database_setup=0
server_pid=""
db_url=""
active_effects_file=""
active_server_log=""

stop_server() {
  if [[ -n "$server_pid" ]]; then
    kill -TERM "$server_pid" >/dev/null 2>&1 || true
    wait "$server_pid" >/dev/null 2>&1 || true
    server_pid=""
  fi
}

cleanup() {
  status=$?
  trap - EXIT
  stop_server

  if [[ "$database_setup" -eq 1 && -n "$db_url" ]]; then
    env -i PATH="$PATH" HOME="$tmpdir" NODE_ENV=test TEST_DATABASE_URL="$db_url" \
      node --import tsx scripts/setup-isolated-runtime-database.ts teardown \
      >/dev/null 2>&1 || status=1
  fi
  if [[ "$db_started" -eq 1 ]]; then
    env -i PATH="$PATH" HOME="$tmpdir" pg_ctl -D "$tmpdir/data" -m fast stop \
      >/dev/null 2>&1 || status=1
  fi
  rm -rf "$tmpdir"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

db_port=$(env -i PATH="$PATH" HOME="$tmpdir" node -e '
  const server = require("node:net").createServer();
  server.listen(0, "127.0.0.1", () => {
    process.stdout.write(String(server.address().port));
    server.close();
  });
')
db_name="gustafta_full_boot_integration_test"
db_url="postgresql://fixture@127.0.0.1:${db_port}/${db_name}"

env -i PATH="$PATH" HOME="$tmpdir" initdb -D "$tmpdir/data" -A trust -U fixture --no-locale \
  >/dev/null
env -i PATH="$PATH" HOME="$tmpdir" pg_ctl -D "$tmpdir/data" -l "$tmpdir/postgres.log" \
  -o "-h 127.0.0.1 -p $db_port -k $tmpdir" -w start >/dev/null
db_started=1
env -i PATH="$PATH" HOME="$tmpdir" createdb -h 127.0.0.1 -p "$db_port" -U fixture "$db_name"

# Prove the application boot guard rejects a local database before it has its
# disposable marker. The probe never runs migrations or seeds.
guard_output=$(env -i PATH="$PATH" HOME="$tmpdir" NODE_ENV=test \
  ISOLATED_FULL_BOOT_TEST=1 DATABASE_URL="$db_url" TEST_DATABASE_URL="$db_url" \
  node --import tsx scripts/check-isolated-full-boot-guard.ts 2>&1)
grep -q "Unmarked local database rejected before boot" <<<"$guard_output" || {
  echo "Disposable-marker guard did not produce its expected rejection." >&2
  exit 1
}
echo "$guard_output"

# Explicit, one-time preparation: generate schema, stamp the disposable marker,
# then insert only fixed synthetic fixtures.
env -i PATH="$PATH" HOME="$tmpdir" NODE_ENV=test TEST_DATABASE_URL="$db_url" \
  node --import tsx scripts/setup-isolated-runtime-database.ts setup
database_setup=1
env -i PATH="$PATH" HOME="$tmpdir" NODE_ENV=test TEST_DATABASE_URL="$db_url" \
  node --import tsx scripts/seed-isolated-runtime.ts

take_snapshot() {
  local label="$1"
  env -i PATH="$PATH" HOME="$tmpdir" NODE_ENV=test ISOLATED_FULL_BOOT_TEST=1 \
    DATABASE_URL="$db_url" TEST_DATABASE_URL="$db_url" \
    ISOLATED_SNAPSHOT_FILE="$tmpdir/$label.json" \
    node --import tsx scripts/snapshot-isolated-full-boot.ts
}

prepare_application_data() {
  local log_file="$tmpdir/prepare.log"
  env -i PATH="$PATH" HOME="$tmpdir" NODE_ENV=test ISOLATED_FULL_BOOT_TEST=1 \
    ISOLATED_FULL_BOOT_PREPARE=1 ISOLATED_FULL_BOOT_APPLY=1 \
    DATABASE_URL="$db_url" TEST_DATABASE_URL="$db_url" PORT=0 \
    node --import tsx --import ./tests/fixtures/isolated-runtime-network.mjs \
    server/index.ts >"$log_file" 2>&1
  grep -q "ISOLATED_FULL_BOOT_PREPARE_COMPLETE" "$log_file" || {
    echo "Explicit isolated DDL/repair/reference-seed preparation did not complete." >&2
    tail -60 "$log_file" >&2
    return 1
  }
  echo "Explicit database preparation completed before serving HTTP."
  if grep -q "Seed SBU-SKK Ebook.*Error:" "$log_file"; then
    echo "Preparation warning: private full-ebook PDF unavailable; its product seed stayed inactive."
  fi
  if grep -q "Seed SBU-SKK Funnel.*Error:" "$log_file"; then
    echo "Preparation warning: private mini-ebook PDF unavailable; its product seed stayed inactive."
  fi
  if grep -q "Chatbot Modules.*Error:" "$log_file"; then
    echo "Preparation warning: chatbot-module seed could not resolve part of the empty catalog."
  fi
  report_missing_pdf_source "SBU-SKK main ebook (265 pages)" \
    "dist/private-assets/sbu-skk-tanpa-bingung-v2.2.0.pdf" \
    "attached_assets/sbu-skk-tanpa-bingung-v2.2.0.pdf"
  report_missing_pdf_source "SBU-SKK toolkit supplement (30 pages)" \
    "dist/private-assets/sbu-skk-lampiran-toolkit-v1.1.0.pdf" \
    "attached_assets/sbu-skk-lampiran-toolkit-v1.1.0.pdf"
  report_missing_pdf_source "SBU-SKK mini ebook (20 pages)" \
    "dist/private-assets/mini-ebook-sbu-skk-v1.1.0.pdf" \
    "attached_assets/mini-ebook-sbu-skk-v1.1.0.pdf"
  report_missing_pdf_source "Kepdirjen PU 281/2026 source (186 pages)" \
    "dist/private-assets/KEP_DIRJEN_BK_281_STANDAR_SKEMA_SERTIFIKASI_26_AGUSTUS_2026_SU_1788273103134.pdf" \
    "attached_assets/KEP_DIRJEN_BK_281_STANDAR_SKEMA_SERTIFIKASI_26_AGUSTUS_2026_SU_1788273103134.pdf"
}

report_missing_pdf_source() {
  local label="$1"
  local dist_path="$2"
  local source_path="$3"
  if [[ ! -f "$dist_path" && ! -f "$source_path" ]]; then
    echo "Missing private PDF source: $label"
  fi
}

start_full_server() {
  local label="$1"
  local ready_file="$tmpdir/$label.ready"
  local effects_file="$tmpdir/$label-boot-effects.jsonl"
  local log_file="$tmpdir/$label.log"
  active_effects_file="$effects_file"
  active_server_log="$log_file"

  env -i PATH="$PATH" HOME="$tmpdir" NODE_ENV=test ISOLATED_FULL_BOOT_TEST=1 \
    DATABASE_URL="$db_url" TEST_DATABASE_URL="$db_url" \
    PORT=0 ISOLATED_FULL_BOOT_READY_FILE="$ready_file" \
    ISOLATED_BOOT_EFFECTS_FILE="$effects_file" ISOLATED_BOOT_EFFECTS_ASSERT_CLEAN=1 \
    ISOLATED_VITE_CACHE_DIR="$tmpdir/$label-vite-cache" \
    node --import tsx --import ./tests/fixtures/isolated-runtime-network.mjs \
    server/index.ts >"$log_file" 2>&1 &
  server_pid=$!

  for _ in $(seq 1 600); do
    if [[ -s "$ready_file" ]]; then
      http_port=$(cat "$ready_file")
      [[ "$http_port" =~ ^[0-9]+$ ]] || {
        echo "$label produced an invalid local port." >&2
        tail -40 "$log_file" >&2
        return 1
      }
      export ISOLATED_HTTP_BASE_URL="http://127.0.0.1:$http_port"
      if [[ -s "$effects_file" ]]; then
        echo "$label attempted a boot-time database mutation, cleanup sweep, or application timer." >&2
        cat "$effects_file" >&2
        tail -50 "$log_file" >&2
        return 1
      fi
      echo "$label boot-effect instrumentation recorded no DDL/DML, upload-cleanup query, or application interval."
      echo "$label full server ready on loopback."
      return 0
    fi
    if ! kill -0 "$server_pid" >/dev/null 2>&1; then
      echo "$label full server exited before readiness." >&2
      tail -60 "$log_file" >&2
      return 1
    fi
    sleep 0.5
  done

  echo "$label full server did not become ready in time." >&2
  tail -60 "$log_file" >&2
  return 1
}

run_boot_http_tests() {
  if ! env -i PATH="$PATH" HOME="$tmpdir" NODE_ENV=test ISOLATED_FULL_BOOT_TEST=1 \
    TEST_DATABASE_URL="$db_url" ISOLATED_HTTP_BASE_URL="$ISOLATED_HTTP_BASE_URL" \
    node --import tsx --import ./tests/fixtures/isolated-runtime-network.mjs \
    --test tests/isolated-full-boot-http.test.ts tests/isolated-runtime-http.test.ts; then
    echo "Last server output before the isolated HTTP failure:" >&2
    tail -80 "$active_server_log" >&2
    return 1
  fi
  if [[ -s "$active_effects_file" ]]; then
    echo "Serving process attempted a startup mutation, cleanup sweep, or application interval." >&2
    cat "$active_effects_file" >&2
    return 1
  fi
}

echo "=== Snapshot before explicit application database preparation ==="
take_snapshot before-preparation

echo "=== Explicit DDL, repair, and reference-seed preparation before server boot ==="
prepare_application_data
echo "=== Cleanup worker policy and synthetic-only cleanup verification ==="
env -i PATH="$PATH" HOME="$tmpdir" NODE_ENV=test ISOLATED_FULL_BOOT_TEST=1 \
  DATABASE_URL="$db_url" TEST_DATABASE_URL="$db_url" \
  node --import tsx --import ./tests/fixtures/isolated-runtime-network.mjs \
  --test tests/isolated-upload-cleanup.test.ts
take_snapshot after-preparation

echo "=== First full server/index.ts boot with all startup mutations disabled ==="
start_full_server first
run_boot_http_tests
take_snapshot after-first
stop_server

echo "=== Second full server/index.ts boot with boot mutations disabled ==="
start_full_server second
run_boot_http_tests
take_snapshot after-second

node - "$tmpdir/after-preparation.json" "$tmpdir/after-first.json" \
  "$tmpdir/after-second.json" <<'NODE'
const fs = require("node:fs");
const prepared = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const first = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
const second = JSON.parse(fs.readFileSync(process.argv[4], "utf8"));
if (prepared.hash !== first.hash) {
  console.error("First serving boot changed database state after explicit preparation.");
  console.error(`prepared=${prepared.hash} first=${first.hash}`);
  process.exit(1);
}
if (first.hash !== second.hash) {
  console.error("Second serving boot changed database state; startup is not repeatable.");
  console.error(`first=${first.hash} second=${second.hash}`);
  process.exit(1);
}
console.log(`Preparation-to-first-boot snapshot matches: ${first.hash}`);
console.log(`First-to-second-boot snapshots match: ${second.hash}`);
NODE

echo "=== Explicit expiry dry-run and synthetic-only apply ==="
env -i PATH="$PATH" HOME="$tmpdir" NODE_ENV=test ISOLATED_FULL_BOOT_TEST=1 \
  ISOLATED_RUN_EXPIRY_TEST=1 TEST_DATABASE_URL="$db_url" \
  ISOLATED_HTTP_BASE_URL="$ISOLATED_HTTP_BASE_URL" \
  node --import tsx --import ./tests/fixtures/isolated-runtime-network.mjs \
  --test --test-name-pattern="server startup does not expire synthetic subscriptions" \
  tests/isolated-runtime-http.test.ts

stop_server
echo "Full isolated boot test passed; cleanup will drop the marked schema, stop PostgreSQL, and remove temporary files."
