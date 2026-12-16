#!/usr/bin/env node

// One-off, read-only schema metadata inspection. This file is not imported by
// the application. Live mode is gated by an externally supplied SHA-256 hash.

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RUNNER_PATH = fileURLToPath(import.meta.url);
const MANAGED_SCHEMAS = [
  "auth",
  "storage",
  "realtime",
  "extensions",
  "graphql",
  "graphql_public",
  "supabase_migrations",
  "supabase_functions",
  "vault",
  "pgsodium",
  "pgsodium_masks",
  "pgbouncer",
  "cron",
  "net",
  "pgmq",
];

const SECTIONS = [
  {
    name: "schemas",
    sql: `
      SELECT n.nspname AS schema_name
      FROM pg_catalog.pg_namespace n
      WHERE n.nspname <> 'information_schema'
        AND n.nspname !~ '^pg_'
        AND n.nspname <> ALL(ARRAY[${MANAGED_SCHEMAS.map((s) => `'${s}'`).join(",")}])
      ORDER BY n.nspname
    `,
  },
  {
    name: "extensions",
    sql: `
      SELECT e.extname AS extension_name,
             e.extversion AS extension_version,
             n.nspname AS extension_schema
      FROM pg_catalog.pg_extension e
      JOIN pg_catalog.pg_namespace n ON n.oid = e.extnamespace
      ORDER BY e.extname
    `,
  },
  {
    name: "tables_columns",
    sql: `
      SELECT c.table_schema, c.table_name, c.ordinal_position,
             c.column_name, c.data_type, c.udt_name, c.is_nullable,
             (c.column_default IS NOT NULL) AS has_default,
             c.is_identity, c.is_generated
      FROM information_schema.columns c
      JOIN information_schema.tables t
        ON t.table_schema = c.table_schema AND t.table_name = c.table_name
      WHERE t.table_type = 'BASE TABLE'
        AND c.table_schema <> 'information_schema'
        AND c.table_schema !~ '^pg_'
        AND c.table_schema <> ALL(ARRAY[${MANAGED_SCHEMAS.map((s) => `'${s}'`).join(",")}])
      ORDER BY c.table_schema, c.table_name, c.ordinal_position
    `,
  },
  {
    name: "constraints",
    sql: `
      SELECT ns.nspname AS table_schema, tbl.relname AS table_name,
             con.conname AS constraint_name, con.contype AS constraint_type,
             con.convalidated AS validated,
             ARRAY(
               SELECT a.attname
               FROM unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord)
               JOIN pg_catalog.pg_attribute a
                 ON a.attrelid = tbl.oid AND a.attnum = k.attnum
               ORDER BY k.ord
             ) AS columns,
             refns.nspname AS referenced_schema,
             ref.relname AS referenced_table,
             ARRAY(
               SELECT a.attname
               FROM unnest(con.confkey) WITH ORDINALITY AS k(attnum, ord)
               JOIN pg_catalog.pg_attribute a
                 ON a.attrelid = ref.oid AND a.attnum = k.attnum
               ORDER BY k.ord
             ) AS referenced_columns
      FROM pg_catalog.pg_constraint con
      JOIN pg_catalog.pg_class tbl ON tbl.oid = con.conrelid
      JOIN pg_catalog.pg_namespace ns ON ns.oid = tbl.relnamespace
      LEFT JOIN pg_catalog.pg_class ref ON ref.oid = con.confrelid
      LEFT JOIN pg_catalog.pg_namespace refns ON refns.oid = ref.relnamespace
      WHERE con.contype IN ('p', 'f', 'u', 'c', 'x')
        AND ns.nspname <> 'information_schema'
        AND ns.nspname !~ '^pg_'
        AND ns.nspname <> ALL(ARRAY[${MANAGED_SCHEMAS.map((s) => `'${s}'`).join(",")}])
      ORDER BY ns.nspname, tbl.relname, con.conname
    `,
  },
  {
    name: "indexes",
    sql: `
      SELECT ns.nspname AS table_schema, tbl.relname AS table_name,
             idx.relname AS index_name, i.indisunique AS is_unique,
             i.indisprimary AS is_primary, i.indisvalid AS is_valid,
             i.indisready AS is_ready, i.indnatts AS total_columns,
             (i.indpred IS NOT NULL) AS is_partial
      FROM pg_catalog.pg_index i
      JOIN pg_catalog.pg_class tbl ON tbl.oid = i.indrelid
      JOIN pg_catalog.pg_namespace ns ON ns.oid = tbl.relnamespace
      JOIN pg_catalog.pg_class idx ON idx.oid = i.indexrelid
      WHERE ns.nspname <> 'information_schema'
        AND ns.nspname !~ '^pg_'
        AND ns.nspname <> ALL(ARRAY[${MANAGED_SCHEMAS.map((s) => `'${s}'`).join(",")}])
      ORDER BY ns.nspname, tbl.relname, idx.relname
    `,
  },
  {
    name: "enums",
    sql: `
      SELECT ns.nspname AS enum_schema, typ.typname AS enum_name,
             en.enumlabel AS enum_label, en.enumsortorder AS sort_order
      FROM pg_catalog.pg_type typ
      JOIN pg_catalog.pg_namespace ns ON ns.oid = typ.typnamespace
      JOIN pg_catalog.pg_enum en ON en.enumtypid = typ.oid
      WHERE ns.nspname <> 'information_schema'
        AND ns.nspname !~ '^pg_'
        AND ns.nspname <> ALL(ARRAY[${MANAGED_SCHEMAS.map((s) => `'${s}'`).join(",")}])
      ORDER BY ns.nspname, typ.typname, en.enumsortorder
    `,
  },
  {
    name: "sequences",
    sql: `
      SELECT sequence_schema, sequence_name, data_type,
             start_value, minimum_value, maximum_value, increment, cycle_option
      FROM information_schema.sequences
      WHERE sequence_schema <> 'information_schema'
        AND sequence_schema !~ '^pg_'
        AND sequence_schema <> ALL(ARRAY[${MANAGED_SCHEMAS.map((s) => `'${s}'`).join(",")}])
      ORDER BY sequence_schema, sequence_name
    `,
  },
  {
    name: "views_functions_triggers",
    sql: `
      SELECT 'view'::text AS object_type,
             table_schema AS object_schema, table_name AS object_name,
             NULL::text AS signature_or_event, NULL::text AS language,
             NULL::boolean AS security_definer
      FROM information_schema.views
      WHERE table_schema <> 'information_schema'
        AND table_schema !~ '^pg_'
        AND table_schema <> ALL(ARRAY[${MANAGED_SCHEMAS.map((s) => `'${s}'`).join(",")}])
      UNION ALL
      SELECT CASE WHEN p.prokind = 'p' THEN 'procedure' ELSE 'function' END,
             ns.nspname, p.proname,
             pg_catalog.pg_get_function_identity_arguments(p.oid),
             lang.lanname, p.prosecdef
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_namespace ns ON ns.oid = p.pronamespace
      JOIN pg_catalog.pg_language lang ON lang.oid = p.prolang
      WHERE p.prokind IN ('f', 'p')
        AND ns.nspname <> 'information_schema'
        AND ns.nspname !~ '^pg_'
        AND ns.nspname <> ALL(ARRAY[${MANAGED_SCHEMAS.map((s) => `'${s}'`).join(",")}])
      UNION ALL
      SELECT 'trigger', event_object_schema, trigger_name,
             event_object_table || ':' || event_manipulation || ':' ||
               action_timing || ':' || action_orientation,
             NULL::text, NULL::boolean
      FROM information_schema.triggers
      WHERE event_object_schema <> 'information_schema'
        AND event_object_schema !~ '^pg_'
        AND event_object_schema <> ALL(ARRAY[${MANAGED_SCHEMAS.map((s) => `'${s}'`).join(",")}])
      ORDER BY 1, 2, 3, 4
    `,
  },
  {
    name: "rls_policies",
    sql: `
      SELECT ns.nspname AS table_schema, cls.relname AS table_name,
             cls.relrowsecurity AS rls_enabled,
             cls.relforcerowsecurity AS rls_forced,
             pol.polname AS policy_name, pol.polcmd AS policy_command,
             pol.polpermissive AS policy_permissive,
             ARRAY(
               SELECT COALESCE(role.rolname, 'PUBLIC')
               FROM unnest(pol.polroles) AS r(role_oid)
               LEFT JOIN pg_catalog.pg_roles role ON role.oid = r.role_oid
             ) AS policy_roles
      FROM pg_catalog.pg_class cls
      JOIN pg_catalog.pg_namespace ns ON ns.oid = cls.relnamespace
      LEFT JOIN pg_catalog.pg_policy pol ON pol.polrelid = cls.oid
      WHERE cls.relkind IN ('r', 'p')
        AND ns.nspname <> 'information_schema'
        AND ns.nspname !~ '^pg_'
        AND ns.nspname <> ALL(ARRAY[${MANAGED_SCHEMAS.map((s) => `'${s}'`).join(",")}])
        AND (cls.relrowsecurity OR cls.relforcerowsecurity OR pol.oid IS NOT NULL)
      ORDER BY ns.nspname, cls.relname, pol.polname
    `,
  },
  {
    name: "migration_identities",
  },
];

function parseArgs(argv) {
  const out = {};
  const booleanFlags = new Set(["check-network-guard"]);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) throw new Error("invalid_argument");
    const equal = arg.indexOf("=");
    if (equal !== -1) {
      out[arg.slice(2, equal)] = arg.slice(equal + 1);
    } else {
      const key = arg.slice(2);
      if (booleanFlags.has(key)) {
        out[key] = true;
        continue;
      }
      const value = argv[i + 1];
      if (!value || value.startsWith("--")) throw new Error("missing_argument_value");
      out[key] = value;
      i += 1;
    }
  }
  return out;
}

function emit(summary) {
  process.stdout.write(`${JSON.stringify(summary)}\n`);
}

async function runnerHash() {
  const bytes = await readFile(RUNNER_PATH);
  return createHash("sha256").update(bytes).digest("hex");
}

function safeSqlstate(error) {
  return typeof error?.code === "string" && /^[0-9A-Z]{5}$/.test(error.code)
    ? error.code
    : "QUERY_FAILED";
}

function hasForbiddenOfflineKeys() {
  const forbidden = /^(DATABASE_URL(?:_POOLED)?|PGHOST|PGPORT|PGUSER|PGPASSWORD|PGDATABASE|.*(?:API_KEY|TOKEN|SECRET|PASSWORD))$/i;
  return Object.keys(process.env).some((key) => forbidden.test(key));
}

function assertOfflineTarget() {
  const root = path.resolve(process.env.STAGE1F3_CLUSTER_ROOT || "");
  const socketDir = path.resolve(process.env.STAGE1F3_SOCKET || "");
  const database = process.env.STAGE1F3_DATABASE || "";
  const markerPath = path.join(root, ".stage1f3-disposable");
  if (
    process.env.STAGE1F3_DISPOSABLE !== "1" ||
    hasForbiddenOfflineKeys() ||
    !root.startsWith("/tmp/stage1f3.") ||
    !(socketDir === root || socketDir.startsWith(`${root}${path.sep}`)) ||
    !/^[a-z][a-z0-9_]*_integration_test$/.test(database)
  ) {
    throw new Error("offline_target_rejected");
  }
  return { root, socketDir, database, markerPath };
}

function installOfflineNetworkGuard(socketDir, port) {
  const permittedSocket = path.join(socketDir, `.s.PGSQL.${port}`);
  const originalConnect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function guardedConnect(...args) {
    const first = args[0];
    const socketPath =
      typeof first === "string" &&
      (args.length === 1 || (args.length === 2 && args[1] === undefined))
        ? first
        : first && typeof first === "object"
          ? first.path
          : undefined;
    if (socketPath !== permittedSocket) {
      throw new Error("offline_network_denied");
    }
    return originalConnect.apply(this, args);
  };
  globalThis.fetch = async () => {
    throw new Error("offline_network_denied");
  };
}

async function loadClient() {
  const mod = await import("pg");
  const Client = mod.Client ?? mod.default?.Client;
  if (!Client) throw new Error("pg_client_unavailable");
  return Client;
}

async function runNetworkGuardProbe(socketDir, port) {
  const socket = new net.Socket();
  let blocked = false;
  try {
    socket.connect(5432, "203.0.113.8");
  } catch {
    blocked = true;
  } finally {
    socket.destroy();
  }
  emit({
    mode: "offline-network-guard-check",
    nonLocalNetworkBlocked: blocked,
  });
  return blocked;
}

async function migrationIdentities(client) {
  // drizzle.config.ts does not override migrations.schema/table. The installed
  // drizzle-kit config contract documents PostgreSQL's default as
  // drizzle.__drizzle_migrations.
  const metadata = await client.query(`
    SELECT a.attname AS column_name, t.typname AS type_name
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid
    JOIN pg_catalog.pg_type t ON t.oid = a.atttypid
    WHERE n.nspname = 'drizzle'
      AND c.relname = '__drizzle_migrations'
      AND c.relkind IN ('r', 'p')
      AND a.attnum > 0
      AND NOT a.attisdropped
    ORDER BY a.attnum
  `);
  if (metadata.rowCount === 0) {
    return {
      status: "absent",
      candidate: "drizzle.__drizzle_migrations",
      identities: [],
    };
  }
  const columns = new Map(metadata.rows.map((row) => [row.column_name, row.type_name]));
  const usable =
    columns.get("hash") === "text" &&
    (columns.get("created_at") === "int8" || columns.get("created_at") === "int4");
  if (!usable) {
    return {
      status: "uncertain",
      candidate: "drizzle.__drizzle_migrations",
      identities: [],
    };
  }
  const identities = await client.query(`
    SELECT hash, created_at
    FROM drizzle.__drizzle_migrations
    ORDER BY created_at
  `);
  return {
    status: "present",
    candidate: "drizzle.__drizzle_migrations",
    identities: identities.rows,
  };
}

async function runInspection({ mode, failureAfter }) {
  let client;
  let connected = false;
  let transactionStarted = false;
  let readOnlyConfirmed = false;
  let rollbackConfirmed = false;
  let clientClosed = false;
  let connectionErrorObserved = false;
  let version = null;
  let currentSection = "connection";
  const sections = [];
  let failure = null;

  try {
    const Client = await loadClient();
    const config =
      mode === "offline"
        ? {
            host: process.env.STAGE1F3_SOCKET,
            port: Number(process.env.STAGE1F3_PORT),
            database: process.env.STAGE1F3_DATABASE,
            user: "postgres",
            connectionTimeoutMillis: 5000,
          }
        : {
            connectionString: process.env.DATABASE_URL,
            connectionTimeoutMillis: 7000,
          };
    if (mode === "live" && !config.connectionString) {
      throw Object.assign(new Error("missing_database_url"), { code: "08001" });
    }

    client = new Client(config);
    client.on("error", () => {
      connectionErrorObserved = true;
    });
    client.connection?.stream?.on("error", () => {
      connectionErrorObserved = true;
    });
    await client.connect();
    connected = true;
    await client.query("BEGIN TRANSACTION READ ONLY");
    transactionStarted = true;
    currentSection = "transaction_setup";
    const readOnly = await client.query("SHOW transaction_read_only");
    readOnlyConfirmed = readOnly.rows[0]?.transaction_read_only === "on";
    if (!readOnlyConfirmed) {
      throw Object.assign(new Error("read_only_not_confirmed"), { code: "25006" });
    }
    await client.query("SET LOCAL statement_timeout = '5000ms'");
    await client.query("SET LOCAL lock_timeout = '500ms'");
    const versionResult = await client.query("SHOW server_version");
    version = versionResult.rows[0]?.server_version ?? null;

    for (const section of SECTIONS) {
      currentSection = section.name;
      let result;
      if (failureAfter === section.name) {
        result = await client.query(`
          SELECT probe.missing_stage1f5_column
          FROM (SELECT 1 AS existing_stage1f5_column) AS probe
        `);
      } else if (section.name === "migration_identities") {
        result = await migrationIdentities(client);
      } else {
        result = await client.query(section.sql);
      }
      if (section.name === "migration_identities") {
        sections.push({
          name: section.name,
          status: "success",
          migrationIdentityStatus: result.status,
          candidate: result.candidate,
          identityCount: result.identities.length,
          records: result.identities,
        });
      } else {
        sections.push({
          name: section.name,
          status: "success",
          rowCount: result.rows.length,
          records: result.rows,
        });
      }
    }
  } catch (error) {
    const failedSection = currentSection;
    failure = { section: failedSection, sqlstate: safeSqlstate(error) };
    if (sections.at(-1)?.name === failure.section && sections.at(-1)?.status === "success") {
      sections.pop();
    }
    sections.push({
      name: failure.section,
      status: "failed",
      sqlstate: failure.sqlstate,
    });
  } finally {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
        rollbackConfirmed = true;
      } catch {
        rollbackConfirmed = false;
      }
    }
    if (client) {
      try {
        await client.end();
        clientClosed = true;
      } catch {
        clientClosed = false;
      }
    }
  }

  return {
    mode,
    postgresVersion: version,
    connected,
    readOnlyConfirmed,
    sections,
    allSectionsSucceeded:
      sections.length === SECTIONS.length &&
      sections.every((section) => section.status === "success"),
    retries: 0,
    connectionErrorObserved,
    rollbackAttempted: transactionStarted,
    rollbackConfirmed,
    clientClosed,
    failure,
  };
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch {
    emit({ status: "rejected", reason: "invalid_arguments" });
    process.exitCode = 2;
    return;
  }
  const mode = args.mode;
  if (mode !== "offline" && mode !== "live") {
    emit({ status: "rejected", reason: "explicit_mode_required" });
    process.exitCode = 2;
    return;
  }

  if (mode === "offline") {
    const allowed = new Set(["mode", "offline-failure-after", "check-network-guard"]);
    if (
      Object.keys(args).some((key) => !allowed.has(key)) ||
      (args["check-network-guard"] && args["offline-failure-after"]) ||
      (args["offline-failure-after"] && !SECTIONS.some((s) => s.name === args["offline-failure-after"]))
    ) {
      emit({ mode, status: "rejected", reason: "offline_arguments_invalid" });
      process.exitCode = 2;
      return;
    }
    let target;
    try {
      target = assertOfflineTarget();
      const marker = await readFile(target.markerPath, "utf8");
      if (marker.trim() !== "STAGE1F3_DISPOSABLE_CLUSTER_V1") {
        throw new Error("offline_marker_invalid");
      }
    } catch {
      emit({ mode, status: "rejected", reason: "offline_target_rejected" });
      process.exitCode = 2;
      return;
    }
    const port = Number(process.env.STAGE1F3_PORT);
    if (!Number.isInteger(port) || port < 1024 || port > 65535) {
      emit({ mode, status: "rejected", reason: "offline_target_rejected" });
      process.exitCode = 2;
      return;
    }
    installOfflineNetworkGuard(target.socketDir, port);
    if (args["check-network-guard"]) {
      const blocked = await runNetworkGuardProbe(target.socketDir, port);
      if (!blocked) process.exitCode = 1;
      return;
    }
    const summary = await runInspection({
      mode,
      failureAfter: args["offline-failure-after"],
    });
    emit(summary);
    if (
      args["offline-failure-after"]
        ? !summary.failure || summary.retries !== 0 || !summary.rollbackConfirmed || !summary.clientClosed
        : !summary.allSectionsSucceeded || !summary.readOnlyConfirmed || !summary.rollbackConfirmed || !summary.clientClosed
    ) {
      process.exitCode = 1;
    }
    return;
  }

  const expected = args["expected-sha256"];
  if (
    Object.keys(args).some((key) => !new Set(["mode", "expected-sha256"]).has(key)) ||
    !/^[a-f0-9]{64}$/.test(expected || "")
  ) {
    emit({ mode, status: "rejected", reason: "live_hash_required" });
    process.exitCode = 2;
    return;
  }

  // This check must happen before the first access to process.env.DATABASE_URL.
  const actual = await runnerHash();
  if (actual !== expected) {
    emit({ mode, status: "stopped", reason: "runner_hash_mismatch" });
    process.exitCode = 3;
    return;
  }

  const summary = await runInspection({ mode, failureAfter: null });
  summary.runnerSha256 = actual;
  emit(summary);
  if (
    !summary.allSectionsSucceeded ||
    !summary.readOnlyConfirmed ||
    !summary.rollbackConfirmed ||
    !summary.clientClosed
  ) {
    process.exitCode = 1;
  }
}

main().catch(() => {
  emit({ status: "failed", reason: "runner_internal_error" });
  process.exitCode = 1;
});
