# constantinottner.com

Static site, served by GitHub Pages. No build step: what is in this folder is what is online.

| Folder | Address |
|---|---|
| `index.html`, `style.css`, `main.js` | constantinottner.com |
| `redline/` | constantinottner.com/redline/ |
| `postflight/` | constantinottner.com/postflight/ |
| `site.css` | shared by all pages: smooth change between pages, link back to the homepage |

LiveSky links to the Chrome Web Store. The wind tunnel is not online yet.

## Updating a project

1. Replace the files in that project's folder only. Keep file paths relative (`./film/redline.mp4`, not `/film/...`).
2. Run `python3 tools/connect.py`. It adds the link back to the homepage, the preview for shared links and the LinkedIn address again.
3. Commit and push to `main`. The site updates a minute or two later.

Keep every file under 100 MB, and never commit keys or passwords, because this repository is public.

The Redline film belongs at `redline/film/redline.mp4`. The demo button and the film section appear by themselves once the file is there.

`CNAME` holds the domain. Do not delete it.
