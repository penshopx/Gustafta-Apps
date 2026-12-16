const localHosts = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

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
