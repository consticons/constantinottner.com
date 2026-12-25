"""Gives the homepage's own files a version number taken from their content.

GitHub Pages lets browsers keep every file for 10 minutes. Without a number, a visitor can get the
new index.html together with an old script, and a fix looks as if it never went online.
Run `python3 tools/stamp.py` after changing style.css, main.js or anything in scenes/ (connect.py
runs it too). Running it twice changes nothing. `--check` only reports, and fails if a number is old.
"""
import hashlib
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
# Files that are loaded by others come first, because their number changes the file that loads them.
ORDER = ['scenes/gl.js', 'scenes/cars.js', 'scenes/windtunnel.js', 'scenes/livesky.js', 'scenes/redline.js',
         'scenes/postflight.js', 'main.js', 'index.html', '404.html', 'imprint/index.html']
# './gl.js', './scenes/redline.js', '/scenes/plant.bin', '/img/map.json', "/main.js", "/style.css"
LINK = re.compile(r'''(['"])((?:\./|/)(?:[\w-]+/)*[\w-]+\.(?:js|css|bin|json))(?:\?v=\w+)?\1''')
SHARED = {'/site.css'}  # the project pages load it without a number, so one copy serves all


def stamp(check=False):
    old = []
    for name in ORDER:
        page = ROOT / name

        def number(m):
            quote, link = m[1], m[2]
            target = ROOT / link[1:] if link.startswith('/') else page.parent / link
            if link in SHARED:
                return m[0]
            assert target.exists(), f'{name} loads {link}, which does not exist'
            return f'{quote}{link}?v={hashlib.sha256(target.read_bytes()).hexdigest()[:8]}{quote}'

        text = page.read_text(encoding='utf-8')
        new = LINK.sub(number, text)
        if new != text:
            old.append(name)
            if not check:
                page.write_text(new, encoding='utf-8')
    return old


if __name__ == '__main__':
    check = '--check' in sys.argv
    changed = stamp(check)
    print(('old numbers in ' if check else 'stamped ') + ', '.join(changed) if changed else 'all numbers are current')
    sys.exit(bool(check and changed))
