# Strasbourg map with Leaflet

This exercise places one marker on an interactive map of Strasbourg, France.
The map opens at zoom level 12. The marker displays [a local logo](logo.png) in its popup.

## Preview the map

Run this command from the repository root with Python 3.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the map](http://127.0.0.1:8000/). The page loads Leaflet 1.9.4 from unpkg and tiles from OpenStreetMap.
The marker identifies an example location. Verify the business address before use. The coordinates and directions link work without JavaScript. No build step or API key is required.

1. Check that the logo appears above the marker.
2. Close the popup. Select the marker to open it again.
3. Pan and zoom. Check that the OpenStreetMap attribution stays visible.

## Change the example

| File | What it controls |
| --- | --- |
| [index.html](index.html) | The map container and the Leaflet script and stylesheet. |
| [script.js](script.js) | The initial view, tile provider, marker and popup. |
| [style.css](style.css) | The map dimensions and image sizing. |

To move the example, update the point in the script and the text and directions URL in the HTML.
Leaflet uses latitude first and longitude second.

## Release checks

Check the directions and attribution at 320 CSS pixels and at 200% zoom.
Block the library or the tiles in a local test. Check that the page still offers directions.
Restore access and select **Retry map**.

Before each release, review the [Leaflet releases](https://github.com/Leaflet/Leaflet/releases).
Use the same pinned version for both files. Calculate each integrity value from the reviewed npm package.
Run `openssl dgst -sha384 -binary FILE | openssl base64 -A` on each file and prefix the result with `sha384-`.
Test both assets together. Verify the marker and zoom controls. Check the browser console for integrity errors.

Before public use, review the [OpenStreetMap tile policy](https://operations.osmfoundation.org/policies/tiles/).
Keep the [OpenStreetMap contributor credit](https://www.openstreetmap.org/copyright) visible.
