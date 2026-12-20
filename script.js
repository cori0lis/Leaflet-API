"use strict";

const byId = id => document.getElementById(id);
const mapBox = byId("mapid");
const notice = byId("status");
const load = byId("load");
const copy = byId("copy");
const directions = new URL(document.querySelector(".directions").href);
const coordinates = directions.searchParams.get("destination");
const point = coordinates.split(",").map(Number);
const name = document.querySelector("h1").textContent;
const explanation = "Loads map tiles from OpenStreetMap.";
const instructions = "Use arrow keys to pan and + or − to zoom. Escape closes the popup, then the map.";
const cancel = byId("cancel");
const retry = byId("retry");
let pendingAssets;
let request = 0;
let map;
let marker;
let timeout;
let missingTiles = false;

copy.hidden = false;
copy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(coordinates);
    byId("copy-status").textContent = "Coordinates copied.";
  } catch {
    const label = byId("coordinates");
    label.textContent = coordinates;
    window.getSelection().selectAllChildren(label);
    byId("copy-status").textContent = "Use your device’s Copy command on the selected coordinates.";
  }
});

function asset(path, integrity) {
  return new Promise((resolve, reject) => {
    const style = path.endsWith(".css");
    const id = style ? "leaflet-css" : "leaflet-js";
    if (byId(id)?.dataset.ready) return resolve();
    const node = document.createElement(style ? "link" : "script");
    node.id = id;
    node.integrity = integrity;
    node.crossOrigin = "anonymous";
    if (style) node.rel = "stylesheet";
    node[style ? "href" : "src"] = "leaflet/" + path;
    const timer = setTimeout(fail, 10000);
    function fail() {
      clearTimeout(timer);
      node.remove();
      reject(new Error("Map file unavailable"));
    }
    node.onerror = fail;
    node.onload = () => {
      clearTimeout(timer);
      node.dataset.ready = "true";
      resolve();
    };
    document.head.append(node);
  });
}

function discardMap() {
  clearTimeout(timeout);
  timeout = null;
  byId("center").onclick = null;
  retry.onclick = null;
  map?.remove();
  map = null;
  marker = null;
}

// A hidden map must not fetch tiles when the viewport changes.
window.addEventListener("resize", () => { if (mapBox.hidden) discardMap(); });

function closeMap(failed) {
  ++request;
  const restoreFocus = mapBox.contains(document.activeElement)
    || [byId("close"), byId("center"), cancel, retry].includes(document.activeElement);
  // Reuse a complete map on reopen. Never keep a failed or pending load.
  if (failed || timeout || missingTiles) discardMap();
  else map?.stop();
  cancel.hidden = retry.hidden = mapBox.hidden = byId("center").hidden = byId("close").hidden = true;
  byId("scene").hidden = load.hidden = false;
  load.removeAttribute("aria-disabled");
  load.textContent = failed ? "Retry map" : "Open street map";
  notice.textContent = failed ? "The map is unavailable. You can still save the pin and get directions." : explanation;
  if (restoreFocus) load.focus();
}

function createMap(logo) {
  const animate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  map = L.map(mapBox, {
    scrollWheelZoom: false, zoomAnimation: animate, fadeAnimation: animate, markerZoomAnimation: animate
  }).setView(point, 12);
  const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  });
  const active = map;
  missingTiles = false;
  let failures = 0;
  tiles.on("loading", () => {
    if (map !== active) return;
    failures = 0;
    clearTimeout(timeout);
    timeout = setTimeout(() => { if (map === active) closeMap(true); }, 15000);
  });
  tiles.on("tileerror", () => {
    if (map !== active) return;
    // Leaflet fires "load" even when a tile failed. Keep this map out of the cache.
    if (!missingTiles) {
      missingTiles = true;
      notice.textContent = "Part of the map is missing. You can retry the tiles.";
      retry.hidden = false;
    }
    if (++failures === 2) closeMap(true);
  });
  tiles.on("load", () => {
    if (map !== active) return;
    clearTimeout(timeout);
    timeout = null;
    if (!missingTiles && notice.textContent !== instructions) notice.textContent = instructions;
  });
  retry.onclick = () => {
    if (!missingTiles) return;
    missingTiles = false;
    if (document.activeElement === retry) mapBox.focus();
    retry.hidden = true;
    notice.textContent = "Retrying map tiles…";
    tiles.redraw();
  };
  tiles.addTo(map);
  const popup = document.createElement("div");
  logo.alt = "";
  logo.className = "logo";
  popup.lang = "fr";
  popup.append(logo, name);
  marker = L.marker(point, { alt: name }).addTo(map).bindPopup(popup, {
    maxWidth: 180, autoPanPaddingTopLeft: [5, 85]
  }).openPopup();
  byId("center").onclick = () => {
    map.setView(point, 12, { animate: false });
    marker.openPopup();
  };
}

function showMap(logo) {
  mapBox.hidden = false;
  byId("scene").hidden = true;
  if (!map) createMap(logo);
  byId("center").hidden = byId("close").hidden = false;
  notice.textContent = instructions;
  if (document.activeElement === load || document.activeElement === cancel) mapBox.focus();
  load.hidden = cancel.hidden = true;
}

notice.textContent = explanation;
load.hidden = false;
byId("close").addEventListener("click", () => closeMap(false));
cancel.addEventListener("click", () => closeMap(false));
// Handle Escape before Leaflet removes a focused popup control.
mapBox.closest("section").addEventListener("keydown", event => {
  if (event.key !== "Escape" || event.repeat || event.isComposing || (mapBox.hidden && cancel.hidden)) return;
  event.preventDefault();
  event.stopPropagation();
  if (!mapBox.hidden && marker.isPopupOpen()) {
    marker.closePopup();
    mapBox.focus();
  } else {
    closeMap(false);
  }
}, true);
load.addEventListener("click", async () => {
  if (load.hasAttribute("aria-disabled")) return;
  const current = ++request;
  load.setAttribute("aria-disabled", "true");
  cancel.hidden = false;
  notice.textContent = "Loading the map…";
  try {
    // Fetch the local popup image alongside Leaflet on the first open.
    const logo = map ? null : new Image(296, 213);
    if (logo) logo.src = "logo.png";
    // Let both requests settle before offering a retry to prevent duplicate scripts.
    pendingAssets ??= Promise.allSettled([
      asset("leaflet.css", "sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H"),
      asset("leaflet.js", "sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH")
    ]).finally(() => { pendingAssets = null; });
    const files = await pendingAssets;
    if (current !== request) return;
    if (files.some(result => result.status === "rejected")) closeMap(true);
    else showMap(logo);
  } catch {
    if (current === request) closeMap(true);
  }
});
