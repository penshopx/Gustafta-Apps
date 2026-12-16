#!/usr/bin/env bash
set -euo pipefail

for bin in initdb pg_ctl createdb node; do
  command -v "$bin" >/dev/null || {
    echo "PostgreSQL lokal (initdb/pg_ctl/createdb) dan Node wajib tersedia." >&2
    exit 1
  }
done

tmpdir=$(mktemp -d /tmp/gustafta-isolated-runtime.XXXXXX)
db_started=0
server_pid=""
db_url=""
database_setup=0

cleanup() {
  status=$?
  trap - EXIT

  if [[ -n "$server_pid" ]]; then
    kill -TERM "$server_pid" >/dev/null 2>&1 || true
    wait "$server_pid" >/dev/null 2>&1 || true
    server_pid=""
  fi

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
db_name="gustafta_isolated_runtime_integration_test"
db_url="postgresql://fixture@127.0.0.1:${db_port}/${db_name}"

# env -i prevents application URLs, provider secrets, PG* variables, and Replit
# credentials from reaching the temporary PostgreSQL process.
env -i PATH="$PATH" HOME="$tmpdir" initdb -D "$tmpdir/data" -A trust -U fixture --no-locale \
  >/dev/null
env -i PATH="$PATH" HOME="$tmpdir" pg_ctl -D "$tmpdir/data" -l "$tmpdir/postgres.log" \
  -o "-h 127.0.0.1 -p $db_port -k $tmpdir" -w start >/dev/null
db_started=1
env -i PATH="$PATH" HOME="$tmpdir" createdb -h 127.0.0.1 -p "$db_port" -U fixture "$db_name"

env -i PATH="$PATH" HOME="$tmpdir" NODE_ENV=test TEST_DATABASE_URL="$db_url" \
  node --import tsx scripts/setup-isolated-runtime-database.ts setup
database_setup=1

# Only fixed synthetic users, agents, subscriptions, and analytics are inserted.
env -i PATH="$PATH" HOME="$tmpdir" NODE_ENV=test TEST_DATABASE_URL="$db_url" \
  node --import tsx scripts/seed-isolated-runtime.ts

ready_file="$tmpdir/http-ready-port"
env -i PATH="$PATH" HOME="$tmpdir" NODE_ENV=test ISOLATED_HTTP_TEST=1 \
  DATABASE_URL="$db_url" TEST_DATABASE_URL="$db_url" PORT=0 \
  ISOLATED_HTTP_READY_FILE="$ready_file" \
  node --import tsx --import ./tests/fixtures/isolated-runtime-network.mjs \
  scripts/isolated-http-server.ts >"$tmpdir/http-server.log" 2>&1 &
server_pid=$!

for _ in $(seq 1 200); do
  if [[ -s "$ready_file" ]]; then break; fi
  if ! kill -0 "$server_pid" >/dev/null 2>&1; then
    echo "Isolated HTTP server exited before readiness." >&2
    sed -E 's#postgres(ql)?://[^[:space:]]+#<redacted-local-db-url>#g' "$tmpdir/http-server.log" | tail -40 >&2
    exit 1
  fi
  sleep 0.1
done

if [[ ! -s "$ready_file" ]]; then
  echo "Isolated HTTP server did not become ready." >&2
  sed -E 's#postgres(ql)?://[^[:space:]]+#<redacted-local-db-url>#g' "$tmpdir/http-server.log" | tail -40 >&2
  exit 1
fi
http_port=$(cat "$ready_file")

# No app/provider credentials are inherited by the running server or tests.
env -i PATH="$PATH" HOME="$tmpdir" NODE_ENV=test \
  TEST_DATABASE_URL="$db_url" ISOLATED_HTTP_BASE_URL="http://127.0.0.1:$http_port" \
  node --import tsx --import ./tests/fixtures/isolated-runtime-network.mjs \
  --test tests/isolated-runtime-http.test.ts

echo "Isolated HTTP tests passed; cleanup will stop and remove the disposable cluster."
