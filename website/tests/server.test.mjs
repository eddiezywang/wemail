import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createStaticServer } from "../server.mjs";

async function withServer(run) {
  const rootDir = await mkdtemp(path.join(os.tmpdir(), "wemail-docs-server-"));
  await mkdir(path.join(rootDir, "guide"), { recursive: true });
  await mkdir(path.join(rootDir, "raw"), { recursive: true });
  await mkdir(path.join(rootDir, "_astro"), { recursive: true });
  await writeFile(path.join(rootDir, "index.html"), "<h1>首页</h1>");
  await writeFile(path.join(rootDir, "guide", "index.html"), "<h1>指南</h1>");
  await writeFile(path.join(rootDir, "raw", "guide.md"), "# 指南\n");
  await writeFile(path.join(rootDir, "_astro", "app.abc123.js"), "export {};\n");
  const server = createStaticServer({ rootDir });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    await run({ origin: `http://127.0.0.1:${address.port}`, port: address.port, rootDir });
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    await rm(rootDir, { recursive: true, force: true });
  }
}

function rawRequest(port, requestPath) {
  return new Promise((resolve, reject) => {
    const request = http.request(
      { host: "127.0.0.1", port, path: requestPath, method: "GET" },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => resolve({
          status: response.statusCode,
          body: Buffer.concat(chunks).toString("utf8"),
        }));
      },
    );
    request.on("error", reject);
    request.end();
  });
}

test("serves directory indexes, raw Markdown, assets, and health", async () => {
  await withServer(async ({ origin }) => {
    const home = await fetch(`${origin}/`);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /首页/);

    const guide = await fetch(`${origin}/guide/`);
    assert.equal(guide.status, 200);

    const raw = await fetch(`${origin}/raw/guide.md`);
    assert.equal(raw.headers.get("content-type"), "text/markdown; charset=utf-8");
    assert.equal(raw.headers.get("content-disposition"), "inline");

    const asset = await fetch(`${origin}/_astro/app.abc123.js`);
    assert.match(asset.headers.get("cache-control"), /immutable/);

    const health = await fetch(`${origin}/healthz`);
    assert.equal(health.status, 200);
    assert.equal(await health.text(), "ok\n");
  });
});

test("rejects links that resolve outside the site root", async () => {
  const outside = await mkdtemp(path.join(os.tmpdir(), "wemail-docs-outside-"));
  try {
    await writeFile(path.join(outside, "private.txt"), "private content");
    await withServer(async ({ port, rootDir }) => {
      await symlink(outside, path.join(rootDir, "external"), "junction");
      const result = await rawRequest(port, "/external/private.txt");
      assert.equal(result.status, 403);
      assert.doesNotMatch(result.body, /private content/);
    });
  } finally {
    await rm(outside, { recursive: true, force: true });
  }
});

test("returns bounded responses for missing and unsafe paths", async () => {
  await withServer(async ({ origin, port }) => {
    const missing = await fetch(`${origin}/missing/`);
    assert.equal(missing.status, 404);
    assert.equal(await missing.text(), "Not Found\n");

    const traversal = await rawRequest(port, "/%2e%2e/secret.txt");
    assert.equal(traversal.status, 403);
    assert.equal(traversal.body, "Forbidden\n");

    const encodedBackslash = await rawRequest(port, "/..%5csecret.txt");
    assert.equal(encodedBackslash.status, 403);
  });
});

test("proxies known download artifacts to the configured feed and leaves the rest static", async () => {
  // Mock feed: answers only the two mapped paths; anything else is 404.
  const feed = http.createServer((request, response) => {
    if (request.url === "/downloads/latest.json") {
      response.writeHead(200, { "Content-Type": "application/json", "Content-Length": "35" });
      response.end(request.method === "HEAD" ? undefined : '{"version":"9.9.9","source":"feed"}\n');
      return;
    }
    if (request.url === "/downloads/mac/arm64/WeMail-9.9.9-arm64.dmg") {
      response.writeHead(200, { "Content-Type": "application/x-apple-diskimage", "Content-Length": "4" });
      response.end(request.method === "HEAD" ? undefined : "DMG!");
      return;
    }
    if (request.url === "/downloads/windows/x64/WeMail-9.9.9-x64.exe") {
      response.writeHead(200, { "Content-Type": "application/octet-stream", "Content-Length": "3" });
      response.end(request.method === "HEAD" ? undefined : "EXE");
      return;
    }
    if (request.url === "/downloads/windows/x64/WeMail-portable-win-x64.zip") {
      response.writeHead(200, { "Content-Type": "application/zip", "Content-Length": "4" });
      response.end(request.method === "HEAD" ? undefined : "ZIP!");
      return;
    }
    response.writeHead(404);
    response.end("nope");
  });
  await new Promise((resolve) => feed.listen(0, "127.0.0.1", resolve));
  const feedOrigin = `http://127.0.0.1:${feed.address().port}`;
  const rootDir = await mkdtemp(path.join(os.tmpdir(), "wemail-docs-proxy-"));
  await mkdir(path.join(rootDir, "downloads", "latest"), { recursive: true });
  await writeFile(path.join(rootDir, "downloads", "latest.json"), "{\"version\":\"9.9.9\"}");
  await writeFile(path.join(rootDir, "downloads", "latest", "WeMail-9.9.9-x64.exe"), "LOCAL-EXE");
  const server = createStaticServer({ rootDir, downloadProxy: feedOrigin });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = (p, method = "GET") => fetch(base + p, { method });
  try {
    // mapped: streamed from the feed (even though a local file of the same name exists)
    const dmg = await get("/downloads/latest/WeMail-9.9.9-arm64.dmg");
    assert.equal(dmg.status, 200);
    assert.equal(dmg.headers.get("content-type"), "application/x-apple-diskimage");
    assert.equal(await dmg.text(), "DMG!");
    const exeHead = await get("/downloads/latest/WeMail-9.9.9-x64.exe", "HEAD");
    assert.equal(exeHead.status, 200);
    assert.equal(exeHead.headers.get("content-length"), "3");
    // unmapped names fall through to the static root
    const local = await get("/downloads/latest/WeMail-9.9.9-x64.exe");
    assert.equal(await local.text(), "EXE"); // proxy wins when the name matches a rule
    // the manifest itself comes from the feed too (the site keeps no version info)
    const manifest = await get("/downloads/latest.json");
    assert.equal(manifest.status, 200);
    assert.deepEqual(await manifest.json(), { version: "9.9.9", source: "feed" });
    const unknown = await get("/downloads/latest/WeMail-9.9.9-portable.exe");
    assert.equal(unknown.status, 404);
    // the unversioned portable zip is proxied at its own feed path
    const portable = await get("/downloads/latest/WeMail-portable-win-x64.zip");
    assert.equal(portable.status, 200);
    assert.equal(await portable.text(), "ZIP!");
    // a mapped name the feed does not have (yet) falls back to the static root,
    // so a staged rollout or a missing dmg still serves whatever the site ships
    await writeFile(path.join(rootDir, "downloads", "latest", "WeMail-9.9.9-x64.dmg"), "LOCAL-DMG");
    const fallback = await get("/downloads/latest/WeMail-9.9.9-x64.dmg");
    assert.equal(fallback.status, 200);
    assert.equal(await fallback.text(), "LOCAL-DMG");
    const absent = await get("/downloads/latest/WeMail-9.9.9-x64.zip");
    assert.equal(absent.status, 404);
    // outside /downloads/latest/ nothing is proxied
    await writeFile(path.join(rootDir, "WeMail-9.9.9-x64.exe"), "ROOT-EXE");
    assert.equal(await (await get("/WeMail-9.9.9-x64.exe")).text(), "ROOT-EXE");
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await new Promise((resolve) => feed.close(resolve));
    await rm(rootDir, { recursive: true, force: true });
  }
});
