import { livesky } from './scenes/livesky.js';
import { redline } from './scenes/redline.js';
import { postflight } from './scenes/postflight.js';

// Project list: hovering or focusing a project shows its picture and moves the dot.
const list = document.querySelector('#projects');
const rows = [...list.children];
const pics = [...document.querySelectorAll('.stage [data-for]')];
let current = 'windtunnel', previewed = current, wait = 0;

function pick(id) {
  clearTimeout(wait);
  if (id === current) return;
  current = id;
  rows.forEach((r) => r.classList.toggle('on', r.dataset.id === id));
  pics.forEach((p) => p.classList.toggle('on', p.dataset.for === id));
  moveDot(); play();
}
function moveDot() { list.style.setProperty('--dot', rows.find((r) => r.dataset.id === current).offsetTop + 'px'); }
rows.forEach((r) => {
  const link = r.firstElementChild, id = r.dataset.id;
  // a short pause, so that sweeping over the list does not flash every picture
  link.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { clearTimeout(wait); wait = setTimeout(pick, 70, id); } });
  link.addEventListener('pointerleave', () => clearTimeout(wait));
  link.addEventListener('focus', () => { if (link.matches(':focus-visible')) pick(id); });
  // touch: the first tap shows the picture, the second one opens the project
  link.addEventListener('click', (e) => { if (matchMedia('(hover: none)').matches && previewed !== id) e.preventDefault(); pick(id); previewed = id; });
});
addEventListener('resize', moveDot);
document.fonts.ready.then(moveDot);

// The pictures on the right. Each scene gets its canvas and returns a function that draws one moment.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const scenes = Object.entries({ livesky, redline, postflight }).map(([id, make]) => ({ id, make, canvas: document.querySelector(`.stage canvas[data-for=${id}]`), draw: null, start: 0, shown: '' }));
let raf = 0;

function frame(now) {
  raf = 0;
  let busy = false;
  scenes.forEach((s) => { if (s.id !== current) s.shown = ''; });
  for (const s of scenes) {
    // draw what is on screen, and what is still fading out
    if (!s.draw || (s.id !== current && getComputedStyle(s.canvas).opacity === '0')) continue;
    if (s.id === current && s.shown !== current) { s.shown = current; s.start = now; }
    s.draw(calm.matches ? 8 : now / 1000, calm.matches ? 8 : (now - s.start) / 1000, s.id === current ? mouseOn(s.canvas) : null);
    busy = true;
  }
  if (busy && !calm.matches) play();
}
// Where the mouse is on a picture, or null when it is somewhere else or on the text.
let mouse = null;
function mouseOn(canvas) {
  if (!mouse) return null;
  const r = canvas.getBoundingClientRect(), x = mouse.x - r.left, y = mouse.y - r.top;
  return x > r.width * .06 && x < r.width && y > 0 && y < r.height ? { x, y } : null;
}
addEventListener('pointermove', (e) => { mouse = e.target.closest?.('main, footer a, h1') ? null : { x: e.clientX, y: e.clientY }; if (calm.matches) play(); });
for (const e of ['pointerup', 'pointercancel']) addEventListener(e, (p) => { if (p.pointerType !== 'mouse') mouse = null; });
document.documentElement.addEventListener('pointerleave', () => { mouse = null; });

function play() { if (!raf) raf = requestAnimationFrame(frame); }
addEventListener('resize', play);

// the chosen scene first, the others right after
const load = (s) => s.make(s.canvas).then((draw) => { s.draw = draw; play(); }).catch(() => {
  // no 3D graphics on this device: show the picture instead
  const img = Object.assign(new Image(), { src: `/img/${s.id}.jpg`, alt: '', className: s.canvas.className });
  img.dataset.for = s.id; s.canvas.replaceWith(img); pics.splice(pics.indexOf(s.canvas), 1, img);
});
scenes.forEach(load);
