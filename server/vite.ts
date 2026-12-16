import { type Express } from "express";
import { createServer as createViteServer, createLogger } from "vite";
import { type Server } from "http";
import viteConfig from "../vite.config";
import fs from "fs";
import path from "path";
import { nanoid } from "nanoid";
import { isIsolatedFullBootTestRuntime } from "./lib/isolated-test-runtime";

const viteLogger = createLogger();

export async function setupVite(server: Server, app: Express) {
  const isolatedCacheDir = process.env.ISOLATED_VITE_CACHE_DIR;
  if (isIsolatedFullBootTestRuntime() && !isolatedCacheDir) {
    throw new Error("Isolated full boot requires a temporary Vite cache directory");
  }
  const serverOptions = {
    middlewareMode: true,
    hmr: { server, path: "/vite-hmr" },
    allowedHosts: true as const,
    // Keep the long-lived Replit preview from reusing immutable optimized
    // dependency URLs after a restart or when another Vite test server runs.
    headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" },
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    // Test fixtures use Vite's default cache directory. Isolate the app's
    // optimizer so parallel fixtures cannot replace the app's dependency graph.
    cacheDir: isIsolatedFullBootTestRuntime()
      ? path.resolve(isolatedCacheDir!)
      : path.resolve(import.meta.dirname, "..", "node_modules", ".vite-app"),
    customLogger: {
      ...viteLogger,
      error: (msg, options) => {
        viteLogger.error(msg, options);
        process.exit(1);
      },
    },
    server: serverOptions,
    appType: "custom",
  });

  app.use(vite.middlewares);

  app.use("/{*path}", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "..",
        "client",
        "index.html",
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`,
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({
        "Content-Type": "text/html",
        "Cache-Control": "no-store, max-age=0, must-revalidate",
      }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}
