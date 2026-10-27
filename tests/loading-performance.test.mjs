import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const root = path.resolve("out");
const sceneChunk = /\/_next\/static\/chunks\/(?:\d+|[a-f0-9]{8})\.[a-f0-9]+\.js$/;
const coreChunk = /\/_next\/static\/chunks\/4bd[^/]+\.js$/;
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
let server, browser, origin;

before(async () => {
  await readFile(path.join(root, "index.html"));
  server = createServer(async (request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    const file = path.resolve(root, `.${pathname === "/" ? "/index.html" : pathname}`);
    if (!file.startsWith(root + path.sep)) { response.writeHead(403).end(); return; }
    try {
      const body = await readFile(file);
      response.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
      response.end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    args: ["--use-angle=swiftshader", "--enable-webgl", "--enable-unsafe-swiftshader"],
  });
});

after(async () => {
  await browser?.close();
  if (server) await new Promise(resolve => server.close(resolve));
});

async function newPage() {
  const page = await browser.newPage();
  // External font servers are not part of the chunk-loading behavior under test.
  await page.route("https://fonts.googleapis.com/**", route => route.fulfill({ contentType: "text/css", body: "" }));
  await page.addInitScript(() => {
    window.addEventListener("solibrary:ready", () => { window.hydratedAt = performance.now(); });
  });
  return page;
}

test("3D dependencies preload before hydration finishes", async () => {
  const page = await newPage();
  try {
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route(coreChunk, async route => {
      await new Promise(resolve => setTimeout(resolve, 2000));
      await route.continue();
    });
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    await page.locator("canvas").waitFor({ timeout: 30000 });
    // A canvas can be mounted before Three has submitted its first frame.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const timing = await page.evaluate(() => ({
      hydratedAt: window.hydratedAt,
      chunks: performance.getEntriesByType("resource").filter(entry => /\/chunks\/(?:\d+|[a-f0-9]{8})\.[a-f0-9]+\.js$/.test(entry.name)).map(entry => ({ start: entry.startTime, end: entry.responseEnd })),
      earlyLinks: [...document.querySelectorAll('link[rel="preload"][as="script"]')].map(link => ({ url: link.href, priority: link.fetchPriority })),
      frameAt: performance.now(),
    }));
    console.log("Controlled startup timing (ms):", JSON.stringify(timing));
    assert.ok(timing.chunks.length > 0);
    assert.ok(timing.chunks.some(chunk => chunk.start < timing.hydratedAt), "scene dependencies should start downloading during the delayed core download");
    assert.ok(timing.earlyLinks.some(link => sceneChunk.test(link.url) && link.priority === "low"));
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
});

test("an initial React download failure is retried before hydration", async () => {
  const page = await newPage();
  try {
    let requests = 0;
    await page.route(coreChunk, route => ++requests === 1 ? route.abort("connectionreset") : route.continue());
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.documentElement.dataset.solibraryReady === "true");
    assert.ok(requests >= 2);
    assert.equal(await page.locator("#startup-recovery").isVisible(), false);
    await page.getByRole("button", { name: "All books", exact: true }).click();
    await page.getByRole("dialog").waitFor();
  } finally { await page.close(); }
});

test("interrupted scene downloads recover automatically", async () => {
  const page = await newPage();
  try {
    const attempts = new Map();
    await page.route(sceneChunk, route => {
      const url = route.request().url();
      const count = (attempts.get(url) || 0) + 1;
      attempts.set(url, count);
      return count === 1 ? route.abort("connectionreset") : route.continue();
    });
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    await page.locator("canvas").waitFor({ timeout: 30000 });
    assert.ok([...attempts.values()].some(count => count >= 2));
    assert.ok([...attempts.values()].every(count => count <= 3), "a preload and two import attempts must not trigger duplicate startup retries");
  } finally { await page.close(); }
});

test("persistent scene failures preserve browsing and manual retry", async () => {
  const page = await newPage();
  try {
    await page.route(sceneChunk, route => route.abort("connectionreset"));
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "The room couldn’t download." }).waitFor({ timeout: 15000 });
    await page.getByRole("button", { name: "Browse the collection", exact: true }).click();
    await page.getByRole("dialog").waitFor();
    await page.getByRole("button", { name: "Close dialog" }).click();
    await page.unroute(sceneChunk);
    await page.getByRole("button", { name: "Retry 3D download" }).click();
    await page.locator("canvas").waitFor({ timeout: 30000 });
  } finally { await page.close(); }
});

test("stalled scene requests stop automatic loading within 20 seconds", { timeout: 40000 }, async () => {
  const page = await newPage();
  const pending = [];
  try {
    await page.addInitScript(() => {
      window.sceneScriptStarts = [];
      new MutationObserver(records => {
        for (const record of records) for (const node of record.addedNodes) {
          if (node instanceof HTMLScriptElement && (node.getAttribute("data-webpack") || "").includes(":chunk-")) {
            window.sceneScriptStarts.push({ url: node.src, time: performance.now() });
          }
        }
      }).observe(document, { childList: true, subtree: true });
    });
    await page.route(sceneChunk, route => { pending.push(route); });
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.documentElement.dataset.solibraryReady === "true");
    const started = Date.now();
    await page.getByRole("heading", { name: "The 3D download timed out." }).waitFor({ timeout: 23000 });
    const waited = Date.now() - started;
    assert.ok(waited <= 22000, `loading deadline exceeded: ${waited}ms`);
    const scriptStarts = await page.evaluate(() => window.sceneScriptStarts);
    const firstUrl = scriptStarts[0]?.url;
    const firstChunkAttempts = scriptStarts.filter(entry => entry.url === firstUrl);
    assert.equal(firstChunkAttempts.length, 2, "one automatic retry should follow the first chunk timeout");
    const retryAfter = firstChunkAttempts[1].time - firstChunkAttempts[0].time;
    assert.ok(retryAfter >= 9500 && retryAfter <= 12500, `chunk retry should follow the 10s timeout, observed ${retryAfter}ms`);
    const requestsAtDeadline = pending.length;
    await page.waitForTimeout(2000);
    assert.equal(pending.length, requestsAtDeadline, "automatic retries must stop at the deadline");
    await page.getByRole("button", { name: "Browse the collection", exact: true }).click();
    await page.getByRole("dialog").waitFor();
    console.log(`Chunk retry after ${Math.round(retryAfter)}ms; stopped after ${waited}ms; browsing remains usable.`);
  } finally {
    await Promise.all(pending.map(route => route.abort().catch(() => {})));
    await page.close();
  }
});

test("persistent initial failures show recovery without React", async () => {
  const page = await newPage();
  try {
    await page.route(coreChunk, route => route.abort("connectionreset"));
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    await page.locator("#startup-recovery").waitFor({ state: "visible", timeout: 10000 });
    assert.notEqual(await page.evaluate(() => document.documentElement.dataset.solibraryReady), "true");
  } finally { await page.close(); }
});
