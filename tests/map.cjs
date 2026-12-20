// Test real Leaflet with the published integrity hashes. Each request uses a fixture or the loopback server.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");
const axe = require("axe-core");
const fs = require("node:fs");
const http = require("node:http");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvFlgAAAABJRU5ErkJggg==", "base64");

async function test(browser, mode, local) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 720 },
    javaScriptEnabled: mode !== "noscript",
    reducedMotion: mode === "escape" ? "no-preference" : "reduce",
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async text => { window.copied = text; } },
    });
  });
  const errors = [];
  let block = mode;
  let external = 0;
  let files = 0;
  const holdScript = mode === "cancel" || mode === "escape";
  let delayed;
  let missingTile;
  let recovered = false;
  page.setDefaultTimeout(5000);
  page.on("pageerror", error => errors.push(error.message));
  await page.route(url => url.origin !== new URL(local).origin, route => {
    const { hostname, pathname } = new URL(route.request().url());
    if (hostname === "atlas.test" && pathname.startsWith("/leaflet/")) {
      files++;
      const file = pathname.slice("/leaflet/".length);
      if (holdScript && file === "leaflet.js") {
        delayed = route;
        return;
      }
      if (block === file) return route.abort();
      if (block === "integrity" && file === "leaflet.js") {
        return route.fulfill({ contentType: "text/javascript", body: "" });
      }
    }
    if (hostname === "atlas.test") return route.fulfill({ path: path.join(__dirname, "..", pathname) });
    external++;
    if (hostname !== "tile.openstreetmap.org") errors.push("Unexpected host " + hostname);
    if (hostname === "tile.openstreetmap.org" && block !== "tiles") {
      if (["one-tile", "retry"].includes(block) && !missingTile) {
        missingTile = pathname;
        return route.abort();
      }
      if (pathname === missingTile) recovered = true;
      return route.fulfill({ body: png, contentType: "image/png" });
    }
    return route.abort();
  });
  await page.goto(mode === "noscript" ? local : "https://atlas.test/index.html");
  assert.equal(external, 0);
  assert.equal(files, 0);
  const target = new URL(await page.locator(".directions").getAttribute("href")).searchParams.get("destination");
  assert.match(target, /^48\.579/);
  if (mode === "noscript") {
    assert(await page.locator("noscript").isVisible());
    assert(await page.locator("#load").isHidden());
    const transfer = page.waitForEvent("download");
    await page.locator(".save").press("Enter");
    const file = await transfer;
    const gpx = fs.readFileSync(await file.path(), "utf8");
    const [lat, lon] = target.split(",");
    assert(gpx.includes('lat="' + lat + '" lon="' + lon + '"'));
    assert(gpx.includes('<name>' + await page.textContent("h1") + '</name>'));
    assert.equal(await page.textContent("#coordinates"), Number(lat).toFixed(6) + '° N, ' + Number(lon).toFixed(6) + '° E');
    return page.close();
  }
  async function check() {
    await page.evaluate(axe.source);
    const issues = await page.evaluate(async () => (await axe.run()).violations.map(v => [v.id, v.nodes[0].target]));
    assert.deepEqual(issues, []);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  if (!mode) {
    for (const width of [160, 320, 1280]) {
      await page.setViewportSize({ width, height: 720 });
      await check();
    }
    await page.locator("#copy").click();
    assert.equal(await page.evaluate(() => window.copied), target);
    await page.evaluate(() => {
      navigator.clipboard.writeText = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
    });
    await page.locator("#copy").press("Enter");
    assert.equal(await page.evaluate(() => getSelection().toString()), target);
    await page.setViewportSize({ width: 160, height: 720 });
    await check();
    await page.setViewportSize({ width: 1280, height: 720 });
    assert.equal(await page.getAttribute(".save", "href"), "strasbourg.gpx");
    assert.equal(external, 0);
  }
  if (mode === "retry") {
    await page.evaluate(() => {
      window.warnings = 0;
      const status = document.getElementById("status");
      new MutationObserver(() => {
        if (status.textContent.includes("missing")) window.warnings++;
      }).observe(status, { childList: true });
    });
  }
  const waiting = holdScript ? page.waitForRequest("**/leaflet.js") : null;
  await page.locator("#load").press("Enter");
  if (waiting) {
    await waiting;
    if (mode === "escape") await page.keyboard.press("Escape");
    else await page.locator("#cancel").press("Enter");
    assert(await page.locator("#cancel").isHidden());
    assert(await page.locator("#load").evaluate(el => el === document.activeElement));
    await delayed.fulfill({ path: path.join(__dirname, "../leaflet/leaflet.js") });
    await page.waitForFunction(() => document.getElementById("leaflet-js").dataset.ready);
    assert(await page.locator("#scene").isVisible());
    assert.equal(external, 0);
    assert.equal(await page.locator(".leaflet-tile").count(), 0);
    block = "";
    await page.locator("#load").press("Enter");
  }
  async function settledTiles() {
    await page.locator(".leaflet-tile").first().waitFor({ state: "attached" });
    await page.waitForFunction(() => [...document.querySelectorAll(".leaflet-tile")].every(tile => tile.complete));
  }
  if (mode === "retry") {
    await settledTiles();
    assert.equal(await page.evaluate(() => window.warnings), 1);
    // Compare the pin against the map pane. Popup auto-pan can scroll the entire pane.
    const point = () => page.locator(".leaflet-marker-icon").evaluate(marker => {
      const pin = marker.getBoundingClientRect();
      const pane = marker.closest(".leaflet-map-pane").getBoundingClientRect();
      return [Math.round(pin.x - pane.x), Math.round(pin.y - pane.y)];
    });
    const pin = await point();
    await page.locator("#retry").press("Enter");
    await settledTiles();
    assert(recovered);
    assert.deepEqual(await point(), pin);
    assert(await page.locator("#retry").isHidden());
    assert.match(await page.textContent("#status"), /arrow keys/);
  } else if (mode === "one-tile") {
    await settledTiles();
    assert.ok(missingTile);
    assert.equal(await page.locator(".leaflet-tile").evaluateAll(tiles => tiles.filter(tile => !tile.naturalWidth).length), 1);
    await page.locator("#close").click();
    block = "";
    await page.locator("#load").click();
    await settledTiles();
    assert(recovered, "Reopening must retry the missing tile");
    assert(await page.locator(".leaflet-tile").evaluateAll(tiles => tiles.every(tile => tile.naturalWidth)));
  } else if (block) {
    const retry = page.getByRole("button", { name: "Retry map" });
    await retry.waitFor();
    assert(await page.locator("#scene").isVisible());
    block = "";
    await retry.click();
  }
  await page.locator(".leaflet-popup-close-button").click();
  await page.locator(".leaflet-marker-icon").press("Enter");
  await page.locator("img.logo").waitFor();
  await page.locator("#center").click();
  assert.match(await page.textContent(".leaflet-control-attribution"), /OpenStreetMap/);
  await check();
  await settledTiles();
  const requests = external;
  await page.locator("#close").press("Enter");
  assert(await page.locator("#load").evaluate(el => el === document.activeElement));
  await page.locator("#load").click();
  await page.locator(".leaflet-marker-icon").waitFor();
  assert.equal(await page.locator(".leaflet-control-attribution").count(), 1);
  await settledTiles();
  assert.equal(external, requests, "Reopening a complete map should reuse its tiles");
  if (!mode || mode === "escape") {
    await page.locator(".leaflet-popup-close-button").focus();
    await page.keyboard.down("Escape");
    await page.keyboard.down("Escape");
    await page.keyboard.up("Escape");
    assert(await page.locator("#mapid").evaluate(el => el === document.activeElement));
    await page.keyboard.press("Escape");
    assert(await page.locator("#load").evaluate(el => el === document.activeElement));
    assert(await page.locator("#scene").isVisible());
    await page.setViewportSize({ width: 390, height: 800 });
    await page.locator(".leaflet-marker-icon").waitFor({ state: "detached" });
    assert.equal(external, requests, "A hidden map must not request tiles");
    await page.locator("#load").click();
    await page.locator(".leaflet-marker-icon").waitFor();
    await check();
  }
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  // Chromium downloads bypass request interception. Serve only the no-script fixture on loopback.
  const site = http.createServer((req, res) => {
    const types = { "/index.html": "text/html", "/strasbourg.gpx": "application/gpx+xml", "/style.css": "text/css",
      "/pin.svg": "image/svg+xml", "/strasbourg.svg": "image/svg+xml" };
    if (!Object.hasOwn(types, req.url)) return res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": types[req.url] });
    fs.createReadStream(path.join(__dirname, "..", req.url)).pipe(res);
  });
  try {
    await new Promise((resolve, reject) => site.on("error", reject).listen(0, "127.0.0.1", resolve));
    for (const mode of ["", "noscript", "leaflet.js", "leaflet.css", "integrity", "tiles", "one-tile", "retry", "cancel", "escape"]) {
      await test(browser, mode, "http://127.0.0.1:" + site.address().port + "/index.html");
      console.log("PASS", mode || "navigation, copy, GPX, reflow and axe");
    }
  } finally {
    site.close();
    await browser.close();
  }
})();
