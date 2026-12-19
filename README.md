# Strasbourg map with Leaflet

This exercise places one marker on an interactive map of Strasbourg, France.
The map opens at zoom level 12. The marker displays [a local logo](logo.png) in its popup.

## Preview the map

Run this command from the repository root with Python 3.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the map](http://127.0.0.1:8000/). The page loads Leaflet 1.7.1 from unpkg and tiles from OpenStreetMap.
You need an internet connection. No build step or API key is required.

1. Check that the logo appears above the marker.
2. Close the popup. Select the marker to open it again.
3. Pan and zoom. Check that the OpenStreetMap attribution stays visible.

## Change the example

| File | What it controls |
| --- | --- |
| [index.html](index.html) | The map container and the Leaflet script and stylesheet. |
| [script.js](script.js) | The initial view, tile provider, marker and popup. |
| [style.css](style.css) | The map dimensions and image sizing. |

To move the demo to another city, change both the `setView` center and the marker coordinates.
Leaflet uses latitude first and longitude second.

The map has a fixed size of 900 × 900 pixels. Narrow screens can require horizontal scrolling.
Before public use, review the [OpenStreetMap tile policy](https://operations.osmfoundation.org/policies/tiles/).
Keep the [OpenStreetMap contributor credit](https://www.openstreetmap.org/copyright) visible.
