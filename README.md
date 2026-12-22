# constantinottner.com

Static site, served by GitHub Pages. No build step: what is in this folder is what is online.

| Folder | Address |
|---|---|
| `index.html`, `style.css`, `main.js` | constantinottner.com |
| `scenes/` | the animations on the right of the homepage |
| `redline/` | constantinottner.com/redline/ |
| `postflight/` | constantinottner.com/postflight/ |
| `site.css` | shared by all pages: smooth change between pages, link back to the homepage |

LiveSky links to the Chrome Web Store. The wind tunnel is not online yet.

## Changing the homepage animations

Every animation is one file: `scenes/livesky.js`, `scenes/redline.js`, `scenes/postflight.js`. The values to play with (speed, length of the streams, size of the rings, height and number of towers) are at the top of the file under "the knobs".
Each scene is called with the time, the seconds since it was opened, and the mouse position on the picture (or `null`). LiveSky moves its frame with the mouse, Postflight lifts its tiles.
`img/redline-flow.png` holds the position of every pipe pixel along the way of the water, `img/redline-plant.webp` the drawing, the lit model and its outline.

## Updating a project

1. Replace the files in that project's folder only. Keep file paths relative (`./film/redline.mp4`, not `/film/...`).
2. Run `python3 tools/connect.py`. It adds the link back to the homepage, the preview for shared links and the LinkedIn address again.
3. Commit and push to `main`. The site updates a minute or two later.

Keep every file under 100 MB, and never commit keys or passwords, because this repository is public.

The Redline film belongs at `redline/film/redline.mp4`. The demo button and the film section appear by themselves once the file is there.

`CNAME` holds the domain. Do not delete it.
