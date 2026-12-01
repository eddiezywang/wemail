import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CONTENT_TYPES = new Map([
  [".html", "text/html; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".ico", "image/x-icon"],
  [".woff", "font/woff"],
  [".woff2", "font/woff2"],
  [".md", "text/markdown; charset=utf-8"],
  [".mdx", "text/markdown; charset=utf-8"],
]);

export function contentTypeFor(filePath) {
  return CONTENT_TYPES.get(path.extname(filePath).toLowerCase())
    ?? "application/octet-stream";
}

export function cacheControlFor(requestPath) {
  if (requestPath.startsWith("/_astro/")) {
    return "public, max-age=31536000, immutable";
  }
  if (/\.(?:html|md|mdx)$/i.test(requestPath) || requestPath.endsWith("/")) {
    return "public, max-age=0, must-revalidate";
  }
  return "public, max-age=3600";
}

function responseHeaders(filePath, requestPath) {
  const headers = {
    "Content-Type": contentTypeFor(filePath),
    "Cache-Control": cacheControlFor(requestPath),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  };
  if (/\.(?:md|mdx)$/i.test(filePath)) {
    headers["Content-Disposition"] = "inline";
  }
  return headers;
}

function safeRequestSegments(requestUrl) {
  const rawPath = (requestUrl ?? "/").split(/[?#]/, 1)[0] || "/";
  let decoded;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    const error = new Error("Malformed request path");
    error.statusCode = 400;
    throw error;
  }
  if (decoded.includes("\0")) {
    const error = new Error("Forbidden path");
    error.statusCode = 403;
    throw error;
  }
  const normalized = decoded.replaceAll("\\", "/");
  const segments = normalized.split("/").filter(Boolean);
  if (segments.some((segment) => segment === "." || segment === "..")) {
    const error = new Error("Forbidden path");
    error.statusCode = 403;
    throw error;
  }
  return segments;
}

export async function resolveRequestFile(rootDir, requestUrl) {
  const root = path.resolve(rootDir);
  const segments = safeRequestSegments(requestUrl);
  let candidate = path.resolve(root, ...segments);
  if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) {
    const error = new Error("Forbidden path");
    error.statusCode = 403;
    throw error;
  }

  let candidateStats = await stat(candidate).catch(() => null);
  if (candidateStats?.isDirectory()) {
    candidate = path.join(candidate, "index.html");
    candidateStats = await stat(candidate).catch(() => null);
  }
  if (!candidateStats?.isFile()) return null;
  const realRoot = await realpath(root);
  const realCandidate = await realpath(candidate);
  if (realCandidate !== realRoot && !realCandidate.startsWith(`${realRoot}${path.sep}`)) {
    const error = new Error("Forbidden path");
    error.statusCode = 403;
    throw error;
  }
  return realCandidate;
}

/**
 * Optional: proxy large download artifacts to an external feed instead of
 * serving them from the site root. Off unless WEMAIL_DOWNLOAD_PROXY is set to
 * an absolute http(s) origin. Mapping is by request path:
 *   /downloads/latest.json            -> <origin>/downloads/latest.json
 *   /downloads/latest/WeMail-<ver>-x64.exe            -> <origin>/downloads/windows/x64/<same>
 *   /downloads/latest/WeMail-<ver>-<arm64|x64>.dmg|zip -> <origin>/downloads/mac/<arch>/<same>
 * Unknown names fall through to the static root.
 * Responses are streamed; nothing is cached on the site.
 */
export function createDownloadProxy(origin) {
  const base = new URL(origin).origin;
  const rules = [
    [/^\/downloads\/latest\.json$/, () => "/downloads/latest.json"],
    [/^\/downloads\/latest\/WeMail-([0-9][^/]*)-x64\.exe$/, (m) => `/downloads/windows/x64/WeMail-${m[1]}-x64.exe`],
    [/^\/downloads\/latest\/WeMail-([0-9][^/]*)-(arm64|x64)\.(dmg|zip)$/, (m) => `/downloads/mac/${m[2]}/WeMail-${m[1]}-${m[2]}.${m[3]}`],
    // Unversioned manual-run artifacts (the portable zip) live at the same path on the feed.
    [/^\/downloads\/latest\/WeMail-portable-win-x64\.zip$/, () => "/downloads/latest/WeMail-portable-win-x64.zip"],
  ];
  return async (request, response, requestPath) => {
    let upstream = null;
    for (const [re, to] of rules) {
      const m = requestPath.match(re);
      if (m) { upstream = base + to(m); break; }
    }
    if (!upstream) return false;
    const upstreamRes = await fetch(upstream, { method: request.method === "HEAD" ? "HEAD" : "GET" });
    if (upstreamRes.status === 404) return false; // feed has no such file: fall through to the static root
    if (!upstreamRes.ok) {
      response.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
      response.end(request.method === "HEAD" ? undefined : "Bad Gateway\n");
      return true;
    }
    const headers = { "Content-Type": upstreamRes.headers.get("content-type") ?? "application/octet-stream" };
    const length = upstreamRes.headers.get("content-length");
    if (length) headers["Content-Length"] = length;
    response.writeHead(200, headers);
    if (request.method === "HEAD" || !upstreamRes.body) {
      response.end();
      return true;
    }
    const { Readable } = await import("node:stream");
    Readable.fromWeb(upstreamRes.body).pipe(response);
    return true;
  };
}

export function createStaticServer({ rootDir, downloadProxy = null }) {
  const root = path.resolve(rootDir);
  const proxy = downloadProxy ? createDownloadProxy(downloadProxy) : null;
  return http.createServer(async (request, response) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD" });
      response.end("Method Not Allowed\n");
      return;
    }

    const requestPath = (request.url ?? "/").split(/[?#]/, 1)[0] || "/";
    if (requestPath === "/healthz") {
      response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
      response.end(request.method === "HEAD" ? undefined : "ok\n");
      return;
    }

    if (proxy && (requestPath === "/downloads/latest.json" || requestPath.startsWith("/downloads/latest/"))) {
      try {
        if (await proxy(request, response, requestPath)) return;
      } catch {
        response.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
        response.end(request.method === "HEAD" ? undefined : "Bad Gateway\n");
        return;
      }
    }

    try {
      const filePath = await resolveRequestFile(root, request.url);
      if (!filePath) {
        response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        response.end(request.method === "HEAD" ? undefined : "Not Found\n");
        return;
      }
      response.writeHead(200, responseHeaders(filePath, requestPath));
      if (request.method === "HEAD") {
        response.end();
        return;
      }
      const stream = createReadStream(filePath);
      stream.on("error", () => response.destroy());
      stream.pipe(response);
    } catch (error) {
      const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 500;
      const body = statusCode === 400 ? "Bad Request\n"
        : statusCode === 403 ? "Forbidden\n"
          : "Internal Server Error\n";
      response.writeHead(statusCode, { "Content-Type": "text/plain; charset=utf-8" });
      response.end(request.method === "HEAD" ? undefined : body);
    }
  });
}

const currentFile = fileURLToPath(import.meta.url);
const invokedFile = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedFile === currentFile) {
  const rootDir = path.resolve(process.env.DIST_DIR ?? path.join(path.dirname(currentFile), "dist"));
  const port = Number.parseInt(process.env.PORT ?? "4321", 10);
  const downloadProxy = process.env.WEMAIL_DOWNLOAD_PROXY?.trim() || null;
  if (downloadProxy && !/^https?:\/\//.test(downloadProxy)) {
    throw new Error("WEMAIL_DOWNLOAD_PROXY must be an absolute http(s) origin");
  }
  const server = createStaticServer({ rootDir, downloadProxy });
  server.listen(port, "0.0.0.0", () => {
    process.stdout.write(`WeMail docs listening on http://0.0.0.0:${port}${downloadProxy ? ` (downloads proxied to ${downloadProxy})` : ""}\n`);
  });
  const shutdown = () => server.close(() => process.exit(0));
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}
