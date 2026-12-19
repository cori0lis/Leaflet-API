"use strict";

const mapBox = document.getElementById("mapid");
const notice = document.getElementById("status");
const retry = document.getElementById("retry");

function unavailable() {
  mapBox.hidden = true;
  notice.textContent = "The map is unavailable. You can still get directions.";
  retry.hidden = false;
}

// A fresh page retries both assets with the same integrity checks.
retry.addEventListener("click", () => window.location.reload());

function showMap() {
  // A blocked stylesheet can still have a CSSStyleSheet object.
  mapBox.classList.add("leaflet-container");
  if (!window.L || getComputedStyle(mapBox).overflow !== "hidden") {
    unavailable();
    return;
  }
  mapBox.hidden = false;
  const point = [48.57916455828633, 7.760203076250027];
  const map = L.map(mapBox, {
    scrollWheelZoom: false,
    zoomAnimation: !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  }).setView(point, 12);
  const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  });
  let failures = 0;
  tiles.on("loading", () => { failures = 0; });
  tiles.on("tileerror", () => {
    if (++failures === 2) {
      map.remove();
      unavailable();
    }
  });
  tiles.addTo(map);
  const name = document.querySelector("h1").textContent;
  const popup = document.createElement("div");
  const logo = new Image(296, 213);
  logo.src = "logo.png";
  logo.alt = "";
  logo.className = "logo";
  popup.lang = "fr";
  popup.append(logo, name);
  L.marker(point, { alt: name }).addTo(map).bindPopup(popup, {
    maxWidth: 180,
    autoPanPaddingTopLeft: [5, 85]
  }).openPopup();
}

// Fetch in parallel. Only the interactive map needs the external stylesheet.
const stylesheet = document.getElementById("leaflet-css");
if (window.L) {
  stylesheet.addEventListener("load", showMap, { once: true });
  stylesheet.addEventListener("error", unavailable, { once: true });
  stylesheet.rel = "stylesheet";
} else {
  unavailable();
}
