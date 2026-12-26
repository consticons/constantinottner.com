"""Connects the project pages to constantinottner.com.

Run `python3 tools/connect.py` after replacing a project folder. It adds the link back to the
homepage, the shared stylesheet, the preview tags for shared links and the right LinkedIn address.
Flowsimetric is a single full-screen app and only gets the shared stylesheet.
It also adds the visitor count (Cloudflare Web Analytics) to every page.
At the end it renews the version numbers of the homepage's files (see stamp.py).
Running it twice changes nothing.
"""
import pathlib
import re

from stamp import stamp

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = 'https://constantinottner.com'
LINKEDIN = 'https://www.linkedin.com/in/constantin-ottner'
PREVIEW = {'redline': 'og.jpg', 'postflight': 'poster.jpg'}
CHEVRON = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.500 4L6.500 10L12.500 16"/></svg>'

for name, picture in PREVIEW.items():
    page = ROOT / name / 'index.html'
    if not page.exists():
        continue
    html = page.read_text(encoding='utf-8')
    if '/site.css' not in html:
        # link back to all projects, next to the logo
        short = ' co-short' if 'data-menu' in html else ''
        by = f'<a class="co-by{short}" href="/" title="All projects by Constantin Ottner">{CHEVRON}<span>by Constantin Ottner</span></a>'
        html, found = re.subn(r'(<a class="(?:logo|brand)".*?</a>)', lambda m: m[1] + by, html, count=1, flags=re.S)
        assert found, f'{name}: no logo found'
        html = html.replace('<div id="menu" hidden>', '<div id="menu" hidden><a href="/">All projects</a>')
        html = html.replace('<a id="cta" href="#">', '<a id="cta" href="#" target="_blank" rel="noopener">')
        # preview when the link is shared
        html = re.sub(r'<meta property="og:image" content="[^"]*">', '', html)
        head = (f'<link rel="canonical" href="{SITE}/{name}/">\n<meta property="og:type" content="website">\n'
                f'<meta property="og:url" content="{SITE}/{name}/">\n<meta property="og:image" content="{SITE}/{name}/{picture}">\n'
                '<meta name="twitter:card" content="summary_large_image">\n<link rel="stylesheet" href="/site.css">\n')
        html = html.replace('</head>', head + '</head>', 1)
    html = re.sub(r'https://www\.linkedin\.com/search/results/people/\?keywords=[^\'"]*', LINKEDIN, html)
    # Redline: the demo button and film stay hidden until the film file is in the folder
    if name == 'redline' and 'has-film' not in html:
        html = html.replace('</head>', '<style>html:not(.has-film) [data-film],html:not(.has-film) #film{display:none!important}</style>\n'
                            "<script>fetch('./film/redline.mp4',{method:'HEAD'}).then(r=>r.ok&&document.documentElement.classList.add('has-film')).catch(()=>{})</script>\n</head>", 1)
    # Redline: show the page first, then start the 3D plant. Starting it takes seconds, and the screen would stay empty meanwhile
    if name == 'redline':
        html = re.sub(r'<script type="module" crossorigin src="(\./assets/[^"]+)"></script>',
                      r'<link rel="modulepreload" crossorigin href="\1">\n'
                      r"<script>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(()=>import('\1'),30)))</script>", html)
        # and the loading screen carries the headline, instead of being an empty white page
        hero = re.search(r'<div class="hero" data-ch="hero">(.*?)</div>', html, re.S)
        if hero and 'hero early' not in html:
            html = html.replace('<span>Drawing the plant</span></div>', '<span style="align-self:end;margin-bottom:24vh">Drawing the plant</span>'
                                f'<div class="hero early" style="color:var(--ink);font-weight:400" aria-hidden="true">{hero[1].strip()}</div></div>', 1)
    # the projects are no longer called concepts (Constantin, 26 December 2026)
    html = html.replace('Concept designed by', 'Designed by').replace('Designed by Constantin Ottner', 'Designed by <a href="/">Constantin Ottner</a>')
    if '/imprint/' not in html:
        html = html.replace('Designed by <a href="/">Constantin Ottner</a>', 'Designed by <a href="/">Constantin Ottner</a> · <a href="/imprint/">Imprint &amp; privacy</a>', 1)
    page.write_text(html, encoding='utf-8')
    print('connected', name)

# Flowsimetric brings its own link back and preview tags. It only needs the smooth change between pages.
page = ROOT / 'flowsimetric' / 'index.html'
if page.exists():
    html = page.read_text(encoding='utf-8')
    if '/site.css' not in html:
        html = html.replace('</head>', '<link rel="stylesheet" href="/site.css">\n</head>', 1)
        page.write_text(html, encoding='utf-8')
    print('connected flowsimetric')

# Visitor numbers: Cloudflare Web Analytics, without cookies. The token is public. Numbers: dash.cloudflare.com, Web Analytics.
BEACON = ("<!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' "
          "data-cf-beacon='{\"token\": \"1e48c87ab7d346baa7eca8de142ce4fe\"}'></script><!-- End Cloudflare Web Analytics -->")
for name in ['index.html', '404.html', 'imprint/index.html', 'flowsimetric/index.html', 'redline/index.html', 'redline/app/index.html', 'postflight/index.html', 'postflight/app/index.html']:
    page = ROOT / name
    html = page.read_text(encoding='utf-8') if page.exists() else ''
    if html and 'cloudflareinsights.com' not in html:
        before, end, after = html.rpartition('</body>')
        assert end, f'{name}: no </body> found'
        page.write_text(before + BEACON + '\n' + end + after, encoding='utf-8')
        print('counts visitors:', name)

print('stamped', ', '.join(stamp()) or 'nothing, all numbers are current')
