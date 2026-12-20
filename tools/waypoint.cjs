// Refresh the static GPX from the same pin and name as the interactive map.
const fs = require("node:fs");
const path = require("node:path");
const site = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(site, "index.html"), "utf8");
const [, lat, lon] = html.match(/destination=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)"/);
const [, name] = html.match(/<h1[^>]*>([^<]+)<\/h1>/);
if (Math.abs(lat) > 90 || Math.abs(lon) > 180) throw Error("Invalid destination");
const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<gpx version="1.1" creator="City Atlas" xmlns="http://www.topografix.com/GPX/1/1">',
  '  <wpt lat="' + lat + '" lon="' + lon + '"><name>' + name + '</name></wpt>',
  '</gpx>',
  '',
];
fs.writeFileSync(path.join(site, "strasbourg.gpx"), xml.join("\n"));
