// Test real Leaflet with the published integrity hashes. No request leaves Chromium.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");
const axe = require("axe-core");
const dist = path.dirname(require.resolve("leaflet"));
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvFlgAAAABJRU5ErkJggg==", "base64");

async function test(browser, mode) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 720 },
    javaScriptEnabled: mode !== "noscript",
    reducedMotion: "reduce",
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async text => { window.copied = text; } },
    });
  });
  const errors = [];
  let block = mode;
  let external = 0;
  let missingTile;
  let recovered = false;
  page.setDefaultTimeout(5000);
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => {
    const { hostname, pathname } = new URL(route.request().url());
    if (hostname === "atlas.test") return route.fulfill({ path: path.join(__dirname, "..", pathname) });
    external++;
    if (hostname === "unpkg.com" && pathname.startsWith("/leaflet@1.9.4/dist/")) {
      const file = pathname.split("/dist/")[1];
      if (block === file) return route.abort();
      const headers = { "Access-Control-Allow-Origin": "*" };
      if (block === "integrity" && file === "leaflet.js") {
        return route.fulfill({ contentType: "text/javascript", body: "", headers });
      }
      return route.fulfill({ path: path.join(dist, file), headers });
    }
    if (hostname === "tile.openstreetmap.org" && block !== "tiles") {
      if (block === "one-tile" && !missingTile) {
        missingTile = pathname;
        return route.abort();
      }
      if (pathname === missingTile) recovered = true;
      return route.fulfill({ body: png, contentType: "image/png" });
    }
    return route.abort();
  });
  await page.goto("https://atlas.test/index.html");
  assert.equal(external, 0);
  const target = new URL(await page.locator(".directions").getAttribute("href")).searchParams.get("destination");
  assert.match(target, /^48\.579/);
  if (mode === "noscript") {
    assert(await page.locator("noscript").isVisible());
    assert(await page.locator("#load").isHidden());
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
    const gpx = decodeURIComponent(await page.locator(".save").getAttribute("href"));
    const [lat, lon] = target.split(",");
    assert(gpx.includes('lat="' + lat + '" lon="' + lon + '"'));
    assert.equal(external, 0);
  }
  await page.locator("#load").press("Enter");
  async function settledTiles() {
    await page.locator(".leaflet-tile").first().waitFor({ state: "attached" });
    await page.waitForFunction(() => [...document.querySelectorAll(".leaflet-tile")].every(tile => tile.complete));
  }
  if (mode === "one-tile") {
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
  await page.locator(".leaflet-control-attribution").waitFor();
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
  if (!mode) {
    await page.locator("#close").click();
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
  try {
    for (const mode of ["", "noscript", "leaflet.js", "leaflet.css", "integrity", "tiles", "one-tile"]) {
      await test(browser, mode);
      console.log("PASS", mode || "navigation, copy, GPX, reflow and axe");
    }
  } finally {
    await browser.close();
  }
})();
