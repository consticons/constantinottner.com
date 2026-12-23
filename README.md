# constantinottner.com

Static site, served by GitHub Pages. No build step: what is in this folder is what is online.

| Folder | Address |
|---|---|
| `index.html`, `style.css`, `main.js` | constantinottner.com |
| `scenes/` | the animations on the right of the homepage |
| `flowsimetric/` | constantinottner.com/flowsimetric/, the wind tunnel (one HTML file) |
| `redline/` | constantinottner.com/redline/ |
| `postflight/` | constantinottner.com/postflight/ |
| `site.css` | shared by all pages: smooth change between pages, link back to the homepage |

LiveSky links to the Chrome Web Store.

## Changing the homepage animations

Every animation is one file: `scenes/windtunnel.js`, `scenes/livesky.js`, `scenes/redline.js`, `scenes/postflight.js`. The values to play with (speed, length of the streams, size of the rings, height and number of towers) are at the top of the file under "the knobs".
Each scene is called with the time, the seconds since it was opened, and the mouse position on the picture (or `null`). In Flowsimetric (`windtunnel.js`) the mouse holds a round body that nobody sees and the air flows around it (it only appears with the mouse), LiveSky moves its frame with it, Redline turns and zooms, Postflight turns and lifts its blocks.
`scenes/plant.bin` holds the 3D plant (taken from the Redline page), with the way of the water for every pipe. `scenes/air-formel.bin` holds the solved air around the Formula car, `scenes/cars.js` the shapes of the cars.

## Updating a project

1. Replace the files in that project's folder only. Keep file paths relative (`./film/redline.mp4`, not `/film/...`).
2. Run `python3 tools/connect.py`. It adds the link back to the homepage, the preview for shared links and the LinkedIn address again.
3. Commit and push to `main`. The site updates a minute or two later.

Keep every file under 100 MB, and never commit keys or passwords, because this repository is public.

The Redline film belongs at `redline/film/redline.mp4`. The demo button and the film section appear by themselves once the file is there.

Flowsimetric: replace `flowsimetric/index.html` and `flowsimetric/og.jpg`, then run `connect.py`. Its film belongs at `flowsimetric/film/flowsimetric.mp4`. The "Demo video" entry in the app's "General" menu appears by itself once the file is there.

`CNAME` holds the domain. Do not delete it.

## Data

The LiveSky picture (`img/map.json`) uses flight routes from [OpenFlights](https://openflights.org/data.php) (Open Database License; the routes are from about 2014) and coastlines and borders from [Natural Earth](https://www.naturalearthdata.com) (public domain). The flights are real routes, not live positions.
