import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { promisify } from "node:util";
import { handleApiRequest } from "./lib/api-router";
import paymentsHandler from "./netlify/functions/payments.mts";

const gzipAsync = promisify(zlib.gzip);
const brotliAsync = promisify(zlib.brotliCompress);
const COMPRESSIBLE_EXT = new Set([".html", ".css", ".js", ".mjs", ".json", ".svg", ".xml", ".txt", ".csv"]);

// Load .env locally if variables are not already present
async function loadEnv() {
  try {
    const raw = await fs.readFile(path.resolve(process.cwd(), ".env"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
  } catch {
    // ignore missing .env
  }
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".ico": "image/x-icon",
};

const CLEAN_HTML_ROUTES = new Map([
  ["/", "/index.html"],
  ["/catalogo", "/catalogo.html"],
  ["/producto", "/producto.html"],
  ["/checkout", "/checkout.html"],
  ["/carrito", "/checkout.html"],
  ["/para-tu-negocio", "/para-tu-negocio.html"],
  ["/cotizacion", "/cotizacion.html"],
  ["/cliente", "/cliente.html"],
  ["/cuenta", "/cliente.html"],
  ["/seguimiento", "/seguimiento.html"],
  ["/comparar", "/comparar.html"],
  ["/admin", "/admin.html"],
  ["/nosotros", "/nosotros.html"],
  ["/contacto", "/contacto.html"],
  ["/terminos", "/terminos.html"],
  ["/privacidad", "/privacidad.html"],
]);

const REDIRECT_301 = new Map([
  ["/shop", "/catalogo.html"],
  ["/about-us", "/nosotros.html"],
  ["/cart", "/checkout.html"],
]);

const ROOT_DIR = path.resolve(process.cwd());
const ALLOWED_STATIC_PREFIXES = [
  "/styles.css",
  "/app.js",
  "/js/",
  "/assets/",
  "/data/catalogo.json",
  "/favicon.svg",
  "/sw.js",
  "/sitemap.xml",
  "/robots.txt",
];

function isPublicStaticPath(relPath) {
  if (relPath.endsWith(".html") && !relPath.includes("..")) return true;
  return ALLOWED_STATIC_PREFIXES.some((prefix) => relPath === prefix || relPath.startsWith(prefix));
}

async function toWebRequest(req) {
  const host = req.headers.host || "127.0.0.1:3000";
  const proto = req.headers["x-forwarded-proto"] || "http";
  const fullUrl = `${proto}://${host}${req.url || "/"}`;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (Array.isArray(v)) {
      for (const item of v) headers.append(k, item);
    } else if (v !== undefined) {
      headers.set(k, v);
    }
  }
  const hasBody = !["GET", "HEAD"].includes((req.method || "GET").toUpperCase());
  const chunks = [];
  if (hasBody) {
    for await (const chunk of req) {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
    }
  }
  return new Request(fullUrl, {
    method: req.method,
    headers,
    body: hasBody ? Buffer.concat(chunks) : undefined,
  });
}

async function sendCompressedBody(req, res, statusCode, headersObj, buf, ext) {
  const acceptEnc = String(req.headers["accept-encoding"] || "");
  const canCompress = buf.length >= 1024 && COMPRESSIBLE_EXT.has(ext);
  if (canCompress && acceptEnc.includes("br")) {
    const out = await brotliAsync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } });
    res.writeHead(statusCode, { ...headersObj, "Content-Encoding": "br", Vary: "Accept-Encoding", "Content-Length": out.length });
    res.end(out);
    return;
  }
  if (canCompress && acceptEnc.includes("gzip")) {
    const out = await gzipAsync(buf, { level: 6 });
    res.writeHead(statusCode, { ...headersObj, "Content-Encoding": "gzip", Vary: "Accept-Encoding", "Content-Length": out.length });
    res.end(out);
    return;
  }
  res.writeHead(statusCode, { ...headersObj, "Content-Length": buf.length });
  res.end(buf);
}

async function sendWebResponse(req, res, webRes) {
  const headersObj = {};
  const setCookies = typeof webRes.headers.getSetCookie === "function"
    ? webRes.headers.getSetCookie()
    : [];
  webRes.headers.forEach((val, key) => {
    if (key.toLowerCase() !== "set-cookie" && key.toLowerCase() !== "content-length") headersObj[key] = val;
  });
  if (setCookies.length > 0) {
    headersObj["set-cookie"] = setCookies;
  }
  const buf = Buffer.from(await webRes.arrayBuffer());
  const ct = String(headersObj["content-type"] || "");
  const pseudoExt = ct.includes("json") ? ".json" : ct.includes("csv") ? ".csv" : "";
  await sendCompressedBody(req, res, webRes.status, headersObj, buf, pseudoExt);
}

await loadEnv();

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "127.0.0.1";

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
    const pathname = reqUrl.pathname.replace(/\/+$/, "") || "/";

    // 1. Legacy WooCommerce 301 Redirects
    if (REDIRECT_301.has(pathname)) {
      res.writeHead(301, { Location: REDIRECT_301.get(pathname) });
      res.end();
      return;
    }
    const legacyProdMatch = pathname.match(/^\/product\/([^/]+)$/);
    if (legacyProdMatch) {
      res.writeHead(301, { Location: `/producto.html?slug=${encodeURIComponent(legacyProdMatch[1])}` });
      res.end();
      return;
    }
    const legacyCatMatch = pathname.match(/^\/product-category\/(?:[^/]+\/)?([^/]+)$/);
    if (legacyCatMatch) {
      res.writeHead(301, { Location: `/catalogo.html?category=${encodeURIComponent(legacyCatMatch[1])}` });
      res.end();
      return;
    }

    // 2. Payments function endpoint
    if (pathname.startsWith("/.netlify/functions/payments") || pathname.startsWith("/api/payments/gateway")) {
      const webReq = await toWebRequest(req);
      const webRes = await paymentsHandler(webReq);
      await sendWebResponse(req, res, webRes);
      return;
    }

    // 3. Unified API endpoints (/api/* & /.netlify/functions/api/*)
    if (pathname.startsWith("/api/") || pathname.startsWith("/.netlify/functions/api")) {
      const webReq = await toWebRequest(req);
      const webRes = await handleApiRequest(webReq);
      await sendWebResponse(req, res, webRes);
      return;
    }

    // 4. Static HTML & Assets
    const mappedPath = pathname === "/favicon.ico" ? "/favicon.svg" : (CLEAN_HTML_ROUTES.get(pathname) || pathname);
    if (!isPublicStaticPath(mappedPath)) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Recurso no encontrado.");
      return;
    }

    const diskPath = path.resolve(ROOT_DIR, "." + mappedPath);
    if (!diskPath.startsWith(ROOT_DIR)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }

    const ext = path.extname(diskPath).toLowerCase();
    const stat = await fs.stat(diskPath);
    const range = req.headers.range;
    if (range && (ext === ".mp4" || ext === ".webm")) {
      const m = range.match(/bytes=(\d+)-(\d*)/);
      if (m) {
        const start = Number(m[1]);
        const end = m[2] ? Math.min(Number(m[2]), stat.size - 1) : stat.size - 1;
        const { createReadStream } = await import("node:fs");
        res.writeHead(206, {
          "Content-Range": `bytes ${start}-${end}/${stat.size}`,
          "Accept-Ranges": "bytes",
          "Content-Length": end - start + 1,
          "Content-Type": MIME_TYPES[ext] || "video/mp4",
          "Cache-Control": "public, max-age=31536000, immutable",
        });
        createReadStream(diskPath, { start, end }).pipe(res);
        return;
      }
    }

    const content = await fs.readFile(diskPath);
    const hasVersion = reqUrl.searchParams.has("v");
    const isMediaAsset = mappedPath.startsWith("/assets/") || mappedPath === "/favicon.svg";
    const cacheControl = mappedPath === "/sw.js"
      ? "no-cache"
      : isMediaAsset || (hasVersion && (ext === ".css" || ext === ".js"))
      ? "public, max-age=31536000, immutable"
      : ext === ".css" || ext === ".js"
        ? "public, max-age=604800, stale-while-revalidate=86400"
        : mappedPath === "/data/catalogo.json"
          ? "public, max-age=300, stale-while-revalidate=3600"
          : "no-cache";
    const staticHeaders = {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Accept-Ranges": "bytes",
      "Cache-Control": cacheControl,
      "X-Frame-Options": "SAMEORIGIN",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      ...(mappedPath === "/admin.html" ? { "X-Robots-Tag": "noindex, nofollow" } : {}),
    };
    await sendCompressedBody(req, res, 200, staticHeaders, content, ext);
  } catch (err) {
    if (err && err.code === "ENOENT") {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Página no encontrada.");
      return;
    }
    console.error("Server error:", err);
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Error interno del servidor.");
  }
});

server.listen(PORT, HOST, () => {
  console.log(`El Turco Retail 2027 listo en http://${HOST}:${PORT}`);
});
