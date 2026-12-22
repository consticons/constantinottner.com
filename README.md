# constantinottner.com

Static site, served by GitHub Pages. No build step: what is in this folder is what is online.

| Folder | Address |
|---|---|
| `index.html`, `style.css`, `main.js` | constantinottner.com |
| `windtunnel/` | constantinottner.com/windtunnel/ |
| `redline/` | constantinottner.com/redline/ |
| `postflight/` | constantinottner.com/postflight/ |

LiveSky links to the Chrome Web Store. Wind tunnel and Postflight are marked "In progress" on the homepage and are not linked yet.

When a project is ready, change its `<button>` in `index.html` to `<a href="/folder/">` and "In progress" to "Open".

To update a project, replace the files in its folder and push to `main`. The site updates a minute or two later.
Rules for updates: change only the folder of that project, keep file paths relative (`./film/redline.mp4`, not `/film/...`), keep every file under 100 MB, and never commit keys or passwords, because this repository is public.

`CNAME` holds the domain. Do not delete it.
