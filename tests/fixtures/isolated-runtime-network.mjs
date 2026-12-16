const localHosts = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
const auditFile = process.env.ISOLATED_BOOT_EFFECTS_FILE;
let fsModule;
const isBootAuditActive = () =>
  Boolean(auditFile) && process.env.ISOLATED_BOOT_EFFECTS_PHASE !== "serving";

if (auditFile) {
  fsModule = await import("node:fs");
  fsModule.writeFileSync(auditFile, "", { mode: 0o600 });
}

function recordBootEffect(effect, source = "postgres") {
  if (!isBootAuditActive()) return;
  if (!fsModule) {
    throw new Error("Isolated boot audit filesystem module was not initialized.");
  }
  fsModule.appendFileSync(auditFile, `${JSON.stringify({ effect, source })}\n`, { mode: 0o600 });
}

function hostFromArgs(args) {
  const first = args[0];
  if (first instanceof URL) return first.hostname;
  if (typeof first === "string") {
    try {
      return new URL(first).hostname;
    } catch {
      return "non-local";
    }
  }
  if (first && typeof first === "object") {
    return String(first.hostname || first.host || args[1]?.hostname || "localhost")
      .replace(/^\[|\]$/g, "");
  }
  if (typeof first === "number") {
    const second = args[1];
    return typeof second === "string" ? second.replace(/^\[|\]$/g, "") : "localhost";
  }
  return "non-local";
}

function assertLocal(args, operation) {
  const host = hostFromArgs(args);
  if (!localHosts.has(host)) {
    throw new Error(`Isolated runtime blocked outbound ${operation} to non-local host.`);
  }
}

const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const url = new URL(raw);
  if (!localHosts.has(url.hostname.replace(/^\[|\]$/g, ""))) {
    throw new Error("Isolated runtime blocked outbound fetch.");
  }
  return realFetch(input, init);
};

if (auditFile) {
  const pg = await import("pg");
  const Client = pg.Client ?? pg.default?.Client;
  if (!Client?.prototype?.query) {
    throw new Error("Isolated boot SQL instrumentation could not find pg.Client.query.");
  }
  const originalQuery = Client.prototype.query;
  Client.prototype.query = function (...args) {
    const query = typeof args[0] === "string" ? args[0] : args[0]?.text;
    const sql = String(query || "").replace(/^\s*(?:--[^\n]*\n|\/\*[\s\S]*?\*\/)*/g, "").trim();
    let effect = null;
    if (/^(?:CREATE|ALTER|DROP|TRUNCATE|REINDEX|COMMENT|GRANT|REVOKE)\b/i.test(sql) ||
        (/^DO\b/i.test(sql) && /\b(?:CREATE|ALTER|DROP|TRUNCATE)\b/i.test(sql))) {
      effect = "ddl";
    } else if (/^(?:INSERT|UPDATE|DELETE|MERGE|CALL|REFRESH|VACUUM)\b/i.test(sql) ||
        (/^WITH\b/i.test(sql) && /\b(?:INSERT|UPDATE|DELETE|MERGE)\s/i.test(sql))) {
      effect = "dml";
    } else if (/^SELECT\b/i.test(sql) && /\bFROM\s+(?:public\.)?ruang_simpan_upload_cleanup\b/i.test(sql)) {
      effect = "upload_cleanup_sweep_query";
    }
    if (effect && isBootAuditActive()) {
      recordBootEffect(effect);
      if (process.env.ISOLATED_BOOT_EFFECTS_ASSERT_CLEAN === "1") {
        throw new Error(`Isolated server boot blocked unexpected ${effect}.`);
      }
    }
    return Reflect.apply(originalQuery, this, args);
  };

  const originalSetInterval = globalThis.setInterval;
  globalThis.setInterval = function (callback, delay, ...args) {
    const stack = String(new Error().stack || "");
    const frames = stack
      .split("\n")
      .filter((frame) => frame.includes("/server/") && !frame.includes("/node_modules/"));
    // express-rate-limit's MemoryStore uses a private, process-local interval
    // to expire its in-memory counters; that is not an application worker.
    if (isBootAuditActive() && frames.length && !stack.includes("/node_modules/express-rate-limit/")) {
      recordBootEffect("server_interval_registration", frames[0].trim());
      if (process.env.ISOLATED_BOOT_EFFECTS_ASSERT_CLEAN === "1") {
        throw new Error("Isolated server boot blocked an application interval.");
      }
    }
    return Reflect.apply(originalSetInterval, this, [callback, delay, ...args]);
  };
}

for (const moduleName of ["node:http", "node:https"]) {
  const imported = await import(moduleName);
  const client = imported.default;
  for (const method of ["request", "get"]) {
    const original = client[method];
    client[method] = function (...args) {
      assertLocal(args, method);
      return Reflect.apply(original, this, args);
    };
  }
}

const net = await import("node:net");
const originalConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  assertLocal(args, "socket connection");
  return Reflect.apply(originalConnect, this, args);
};
