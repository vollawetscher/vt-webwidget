import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { handleSignedUrl } from "./signed-url.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const dist = join(root, "dist");

function loadEnvFile(name) {
  const file = join(root, name);
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile(".env");
loadEnvFile(".env.local");

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

const port = Number(process.env.PORT || 4173);

createServer((req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");

  if (url.pathname === "/api/signed-url") {
    if (req.method !== "GET") {
      res.statusCode = 405;
      res.end();
      return;
    }
    void handleSignedUrl(req, res);
    return;
  }

  const decoded = decodeURIComponent(url.pathname);
  let filePath = normalize(join(dist, decoded));
  if (!filePath.startsWith(dist)) {
    res.statusCode = 403;
    res.end();
    return;
  }
  if (decoded.endsWith("/")) filePath = join(filePath, "index.html");

  if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
    const fallback = join(dist, "index.html");
    const isPage = extname(decoded) === "" || decoded.endsWith("/");
    if ((req.method === "GET" || req.method === "HEAD") && isPage && existsSync(fallback)) {
      res.statusCode = 200;
      res.setHeader("content-type", types[".html"]);
      createReadStream(fallback).pipe(res);
      return;
    }
    res.statusCode = 404;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end("Nicht gefunden");
    return;
  }

  res.statusCode = 200;
  res.setHeader("content-type", types[extname(filePath)] || "application/octet-stream");
  createReadStream(filePath).pipe(res);
}).listen(port, "0.0.0.0", () => {
  console.log(`Video.Taxi Hilfe: http://0.0.0.0:${port}`);
});
