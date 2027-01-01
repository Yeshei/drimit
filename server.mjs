import fs from "node:fs";
import http from "node:http";
import path from "node:path";

import { createIntelligenceApi } from "./server/api.mjs";
import firebase from "./firebase-applet-config.json" with { type: "json" };

const dev = process.argv.includes("--dev");
const PORT = Number(process.env.PORT || (dev ? 3000 : 8080));
const app = dev ? (await import("next")).default({ dev, port: PORT }) : null;
await app?.prepare();
const nextHandler = app?.getRequestHandler();
const intelligence = createIntelligenceApi(firebase);
const OUT_DIR = path.join(process.cwd(), "out");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain; charset=utf-8",
};

const server = http.createServer((req, res) => {
  const rawUrl = (req.url || "/").split("?")[0];
  if (["/api/gemini-test", "/api/sources", "/api/intelligence", "/api/media", "/api/render", "/api/gemini-key"].includes(rawUrl))
    return intelligence(req, res);
  if (nextHandler) return nextHandler(req, res);
  let safePath;
  try {
    safePath = path.posix.normalize("/" + decodeURIComponent(rawUrl));
    if (safePath.includes("\0")) throw new URIError();
  } catch {
    res.writeHead(400).end();
    return;
  }
  const isStatic = safePath.startsWith("/_next/");
  let filePath = path.join(OUT_DIR, safePath);
  if (fs.statSync(filePath, { throwIfNoEntry: false })?.isDirectory()) {
    filePath = path.join(filePath, "index.html");
  }
  if (!fs.statSync(filePath, { throwIfNoEntry: false })?.isFile()) {
    if (isStatic || path.extname(safePath) || !req.headers.accept?.includes("text/html")) {
      res.writeHead(404, { "Cache-Control": "no-store" }).end();
      return;
    }
    filePath = path.join(OUT_DIR, "index.html");
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";
  const cacheControl = safePath.startsWith("/_next/static/")
    ? "public, max-age=31536000, immutable"
    : "no-cache";

  const stream = fs.createReadStream(filePath);
  stream.on("error", () => {
    if (!res.headersSent) res.writeHead(404, { "Cache-Control": "no-store" });
    res.end();
  });
  stream.on("open", () => {
    res.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": cacheControl,
    });
    stream.pipe(res);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`DRIMIT server listening on http://0.0.0.0:${PORT}`);
});
