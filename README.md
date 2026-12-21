# Strasbourg map with Leaflet

This exercise places one marker on an interactive map of Strasbourg, France.
The map opens at zoom level 12. The marker displays [a local logo](logo.png) in its popup.

## Preview the map

Run this command from the repository root with Python 3.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the map](http://127.0.0.1:8000/). Select **Open street map** to load Leaflet 1.9.4 from [local files](leaflet/LICENSE) and tiles from OpenStreetMap.
The marker identifies an example location. Verify the business address before use. The coordinates, waypoint and directions link work without JavaScript. No build step or API key is required.

1. Check that the logo appears above the marker. Use **Return to pin** after you move around.
2. Close the popup. Select the marker to open it again.
3. Pan and zoom. Check that the OpenStreetMap attribution stays visible.
4. Press Escape to dismiss the popup. Press Escape again to close the map.
   Escape also cancels a pending load. Use **Copy coordinates** or **Save GPS waypoint** without opening the map.

The opening illustration is a local SVG. Loading the page makes no requests to map providers.
The interactive street map requires a network connection. Directions open Google Maps.

## Change the example

| File | What it controls |
| --- | --- |
| [index.html](index.html) | The destination and map container. |
| [script.js](script.js) | The Leaflet loader, tile provider, and marker. |
| [strasbourg.gpx](strasbourg.gpx) | A static waypoint that works without JavaScript. |
| [style.css](style.css) | The map dimensions and image sizing. |

To move the example, update the heading, coordinate label and directions URL in the HTML. Run `node tools/waypoint.cjs` to update the waypoint from that link and heading.
Leaflet uses latitude first and longitude second.

## Explain the design

**One tile fails, then Leaflet reports that loading finished. You close the map and reopen it.
Should the page reuse the map? What would go wrong if it trusted the final event alone?**

<details>
<summary>Check your reasoning</summary>

Leaflet can emit `load` after a tile error. In [script.js](script.js), `createMap()` records
the error in `missingTiles`. On close, `closeMap()` discards the incomplete map.
Rebuilding costs extra requests but gives the missing tile another chance to load.

Run [the map tests](tests/map.cjs) below. The `one-tile` case checks that reopening fetches
the missing tile. Reopening a complete map at the same size should make no new tile requests.

</details>

## Release checks

Run the isolated tests with Node.js. They use the actual Leaflet files, a simulated clipboard and local tile fixtures.

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" playwright@1.66.1 axe-core@4.14.1
"$deps/node_modules/.bin/playwright" install chromium
NODE_PATH="$deps/node_modules" node tests/map.cjs
```

Check the directions and attribution at 320 CSS pixels and at 200% zoom.
Block the library or the tiles in a local test. Check that the page still offers directions.
Restore access and select **Retry map**. One missing tile keeps the map open.
Use **Retry map tiles** to refresh the current view. Use **Cancel map loading** to stay on the illustration.
Cancelling ignores a late response. It does not stop local files already in transit.

Before each release, review the [Leaflet releases](https://github.com/Leaflet/Leaflet/releases).
Use the same pinned version for both files. Calculate each integrity value from the reviewed npm package.
Run `openssl dgst -sha384 -binary FILE | openssl base64 -A` on each file and prefix the result with `sha384-`.
Test both assets together. Verify the marker and zoom controls. Check the browser console for integrity errors.

Before public use, review the [OpenStreetMap tile policy](https://operations.osmfoundation.org/policies/tiles/).
Keep the [OpenStreetMap contributor credit](https://www.openstreetmap.org/copyright) visible.
