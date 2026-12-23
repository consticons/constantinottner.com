"""Connects the project pages to constantinottner.com.

Run `python3 tools/connect.py` after replacing a project folder. It adds the link back to the
homepage, the shared stylesheet, the preview tags for shared links and the right LinkedIn address.
Flowsimetric is a single full-screen app, so it gets its own few lines at the end.
Running it twice changes nothing.
"""
import pathlib
import re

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
        html = html.replace('Concept designed by Constantin Ottner', 'Concept designed by <a href="/">Constantin Ottner</a>')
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
    page.write_text(html, encoding='utf-8')
    print('connected', name)

# Flowsimetric: the app fills the screen, so the way back and the film sit in its top bar.
# The film button stays hidden until flowsimetric/film/flowsimetric.mp4 is in the folder.
page = ROOT / 'flowsimetric' / 'index.html'
if page.exists():
    html = page.read_text(encoding='utf-8')
    if '/site.css' not in html:
        icon = '' if 'rel="icon"' in html else '<link rel="icon" href="/favicon.svg" type="image/svg+xml">\n'
        head = icon + """<link rel="stylesheet" href="/site.css">
<style>
html:not(.has-film) [data-film]{display:none!important}
header .co-by{margin:0 6px 0 0;padding:6px 0 6px 14px}
#film{width:min(1280px,94vw,calc((100dvh - 110px)*16/9));max-width:none;max-height:none;padding:0;border:0;background:none;color:#fff;overflow:visible}
#film::backdrop{background:rgb(0 0 0/.88)}
#film video{display:block;width:100%;aspect-ratio:16/9;background:#000;border-radius:6px}
#film button{display:block;margin:0 0 10px auto;padding:9px 16px;border:0;border-radius:6px;background:#fff;color:#111}
@media(max-width:1080px){header .co-by{order:-1;margin:0;padding:4px 4px 4px 0;background:none;opacity:1}header .co-by svg{display:block}header .co-by span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}}
@media(max-width:1080px) and (max-height:500px) and (min-aspect-ratio:301/200){header [data-film]{display:none}#lists [data-film]{width:100%;margin-top:10px}}
@media(max-width:700px) and (max-height:500px) and (min-aspect-ratio:301/200){#zen{display:none}}
@media not all and (max-width:1080px) and (max-height:500px) and (min-aspect-ratio:301/200){#lists [data-film]{display:none}}
</style>
<script>fetch('./film/flowsimetric.mp4',{method:'HEAD'}).then(r=>r.ok&&document.documentElement.classList.add('has-film')).catch(()=>{})</script>
"""
        film = """<dialog id="film" aria-label="Demo video"><button>Back to the app</button><video controls playsinline preload="none" src="./film/flowsimetric.mp4"></video></dialog>
<script>{const d=document.querySelector('#film'),v=d.querySelector('video');
// a phone on its side has no room in the bar: there the button follows the templates
const b=document.querySelector('header [data-film]'),c=b.cloneNode(true);document.querySelector('#lists').append(c);
b.onclick=c.onclick=()=>{d.showModal();v.currentTime=0;v.play().catch(()=>{})};
d.querySelector('button').onclick=()=>d.close();d.onclick=e=>{if(e.target===d)d.close()};d.onclose=()=>v.pause();
d.addEventListener('keydown',e=>e.stopPropagation());
// on such a phone the buttons of the design stand in the same bar: start them right after "Test", however long the name is
const land=matchMedia('(max-width:1080px) and (max-height:500px) and (min-aspect-ratio:301/200)'),place=()=>{const o=document.querySelector('#obj'),m=document.querySelector('main');o.style.left=land.matches?document.querySelector('#stage').getBoundingClientRect().right+6-(getComputedStyle(m).position==='static'?0:m.getBoundingClientRect().left)+'px':''};
addEventListener('resize',place);document.fonts.ready.then(place);place()}</script>
"""
        by = f'<a class="co-by" href="/" title="All projects by Constantin Ottner">{CHEVRON}<span>by Constantin Ottner</span></a>'
        for old, new in ((r'</head>', head + '</head>'), (r'<header\b.*?</h1>', None), (r'<button id="shot">', '<button data-film>Demo video</button><button id="shot">'), (r'</body>', film + '</body>')):
            html, found = re.subn(old, lambda m: new or m[0] + by, html, count=1, flags=re.S)
            assert found, f'flowsimetric: {old} not found'
    page.write_text(html, encoding='utf-8')
    print('connected flowsimetric')
