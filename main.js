import { windtunnel } from './scenes/windtunnel.js?v=45638e84';
import { livesky } from './scenes/livesky.js?v=06b741a9';
import { redline } from './scenes/redline.js?v=48f72bd0';
import { postflight } from './scenes/postflight.js?v=efe64231';

// Project list: hovering or focusing a project shows its picture and moves the dot.
const list = document.querySelector('#projects');
const rows = [...list.children];
const pics = [...document.querySelectorAll('.stage [data-for]')];
const PAUSE = 90; // milliseconds on a project before its picture shows, so that sweeping over the list does not flash every picture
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

// On the way from a project to its picture the mouse crosses other projects. They are ignored for as long as it keeps
// heading for the picture. When it stops or turns, the project under it shows at once.
const stage = document.querySelector('.stage');
let trail = []; // the last places of the mouse
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') trail = [...trail.filter((p) => e.timeStamp - p.t < 400), { x: e.clientX, y: e.clientY, t: e.timeStamp }]; }, true);
function headingForPicture() {
  const b = trail.at(-1);
  if (!b || performance.now() - b.t > 100) return false; // it has stopped
  const a = trail.find((p) => p !== b && b.t - p.t < 100) ?? trail.at(-2);
  if (!a || b.x - a.x < 2) return false;
  const box = stage.getBoundingClientRect(), edge = Math.max(box.left + box.width * .17, b.x + 40); // the picture fades in at its left
  const y = b.y + (b.y - a.y) / (b.x - a.x) * (edge - b.x), spare = box.height * .1;
  return y > box.top - spare && y < box.bottom + spare;
}
// A timer that comes late means the browser was busy and mouse moves are still waiting: look again, but not forever.
function arrive(id, due, late = 0) {
  if (id !== current && late < 6 && performance.now() - due > 25) look(id, 30, late + 1);
  else if (id !== current && headingForPicture()) look(id, 30, late);
  else pick(id);
}
function look(id, pause, late) { clearTimeout(wait); wait = setTimeout(arrive, pause, id, performance.now() + pause, late); }
rows.forEach((r) => {
  const link = r.firstElementChild, id = r.dataset.id;
  link.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') look(id, PAUSE); });
  link.addEventListener('pointerleave', () => clearTimeout(wait));
  link.addEventListener('focus', () => { if (link.matches(':focus-visible')) pick(id); });
  // touch: the first tap shows the picture, the second one opens the project
  link.addEventListener('click', (e) => { if (matchMedia('(hover: none)').matches && previewed !== id) e.preventDefault(); pick(id); previewed = id; });
});
addEventListener('resize', moveDot);
document.fonts.ready.then(moveDot);

// The pictures on the right. Each scene gets its canvas and returns a function that draws one moment.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const scenes = Object.entries({ windtunnel, livesky, redline, postflight }).map(([id, make]) => ({ id, make, canvas: document.querySelector(`.stage canvas[data-for=${id}]`), draw: null, start: 0, shown: '' }));
let raf = 0;

function frame(now) {
  raf = 0;
  let busy = false;
  scenes.forEach((s) => { if (s.id !== current) s.shown = ''; });
  for (const s of scenes) {
    // draw what is on screen, and what is still fading out
    if (!s.draw || (s.id !== current && getComputedStyle(s.canvas).opacity === '0')) continue;
    if (s.id === current && s.shown !== current) { s.shown = current; s.start = now; }
    s.draw(calm.matches ? 5.7 : now / 1000, calm.matches ? 5.7 : (now - s.start) / 1000, s.id === current ? mouseOn(s.canvas) : null, hand);
    if (s.id === current) hand.dx = hand.dy = hand.wheel = 0;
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
addEventListener('pointermove', (e) => { hand.at = { x: e.clientX, y: e.clientY }; mouse = e.target.closest?.('main, header, footer') ? null : { x: e.clientX, y: e.clientY }; if (calm.matches) play(); });
for (const e of ['pointerup', 'pointercancel']) addEventListener(e, (p) => { if (p.pointerType !== 'mouse') mouse = null; });
document.documentElement.addEventListener('pointerleave', () => { mouse = null; });

// Turning (Redline, Postflight) and zooming (Redline): what the hand did since the last moment.
const hand = { dx: 0, dy: 0, wheel: 0, down: false, at: null }, fingers = new Map();
const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
for (const grip of document.querySelectorAll('.stage canvas.grip')) {
  const zooms = grip.dataset.for === 'redline';
  grip.addEventListener('pointerdown', (e) => { if (e.button) return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); grip.setPointerCapture(e.pointerId); hand.down = true; grip.classList.add('held'); });
  grip.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId); if (!f) return;
    if (fingers.size === 1) { hand.dx += e.clientX - f.x; if (e.pointerType === 'mouse') hand.dy += e.clientY - f.y; }
    const before = zooms && fingers.size === 2 ? spread() : 0; f.x = e.clientX; f.y = e.clientY;
    if (before) hand.wheel -= Math.log(spread() / before) / .0014;
    play();
  });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) grip.addEventListener(k, (e) => { fingers.delete(e.pointerId); if (!fingers.size) { hand.down = false; grip.classList.remove('held'); } });
  if (zooms) grip.addEventListener('wheel', (e) => { e.preventDefault(); hand.wheel += Math.max(-240, Math.min(240, e.deltaY * [1, 33, 400][e.deltaMode])) * (e.ctrlKey ? 5 : 1); play(); }, { passive: false });
}

function play() { if (!raf) raf = requestAnimationFrame(frame); }
addEventListener('resize', play);

// the chosen scene first, the others right after
const load = (s) => s.make(s.canvas).then((draw) => { s.draw = draw; play(); }).catch(() => {
  // no 3D graphics on this device: show the picture instead
  const img = Object.assign(new Image(), { src: `/img/${s.id}.jpg`, alt: '', className: s.canvas.className });
  img.dataset.for = s.id; s.canvas.replaceWith(img); pics.splice(pics.indexOf(s.canvas), 1, img);
});
scenes.forEach(load);

// The project pages load faster when their files are already here: fetch them quietly once everything else is done.
addEventListener('load', () => setTimeout(async () => {
  if (navigator.connection?.saveData) return;
  for (const page of ['/flowsimetric/', '/redline/', '/postflight/']) {
    // no-cache asks the server whether the page is still the same, so that an update shows at once and not after 10 minutes
    const html = await fetch(page, { cache: 'no-cache' }).then((r) => (r.ok ? r.text() : '')).catch(() => ''), files = [...html.matchAll(/(?:href|src)="(?:\.\/)?((?:assets\/)?[\w.-]+\.(?:js|css|jpg))"/g)].map((q) => page + q[1]).filter((f) => !/og\.jpg/.test(f));
    for (const f of new Set(files)) document.head.append(Object.assign(document.createElement('link'), { rel: 'prefetch', href: f, ...(f.endsWith('.js') ? { crossOrigin: 'anonymous' } : {}) }));
  }
}, 3500));
