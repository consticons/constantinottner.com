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
  moveDot(); start();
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

// LiveSky: a map of Europe with moving planes and a frame that follows the traffic.
const canvas = document.querySelector('.stage canvas');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const plane = new Path2D('M 0 -10 C 1 -8 1.5 -6 1.5 -3 L 10 2 L 10 4 L 1.5 1.5 L 1.5 6 L 4 8.5 L 4 10 L 0 9 L -4 10 L -4 8.5 L -1.5 6 L -1.5 1.5 L -10 4 L -10 2 L -1.5 -3 C -1.5 -6 -1 -8 0 -10 Z');
let map, land, size, raf = 0;

const random = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const wrap = (v, a, b) => ((v - a) % (b - a) + (b - a)) % (b - a) + a;
const r = random(5);
const planes = Array.from({ length: 150 }, () => ({ u: r(), v: r(), a: r() * 6.283, s: 4 + r() * 5 }));

function drawPlane(g, x, y, a, px, fill, outline) {
  g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2); g.scale(px / 20, px / 20);
  if (outline) { g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = '#000'; g.stroke(plane); }
  g.fillStyle = fill; g.fill(plane); g.restore();
}

function scene(g, W, H, t) {
  const west = -9, east = 32, mercator = (d) => Math.log(Math.tan(Math.PI / 4 + d * Math.PI / 360)) * 180 / Math.PI;
  const s = W / (east - west), mid = mercator(47.9), at = (lon, lat) => [(lon - west) * s, H * .5 - (mercator(lat) - mid) * s];
  if (size !== W + 'x' + H) {
    size = W + 'x' + H; land = new Path2D();
    map.europe.forEach((ring) => { ring.forEach((p, i) => { const q = at(p[0], p[1]); i ? land.lineTo(q[0], q[1]) : land.moveTo(q[0], q[1]); }); land.closePath(); });
  }
  g.fillStyle = '#0e0e0e'; g.fill(land); g.strokeStyle = '#3c3c3c'; g.lineWidth = 1; g.stroke(land);
  const k = Math.max(1, W / 920); // planes and frame grow with the picture
  const spots = [[16.4, 48.2], [2.6, 48.9], [11.2, 44.4], [9, 51.6]], T = 5.2, i = Math.floor(t / T);
  const f = Math.max(0, Math.min(1, (t - i * T - 3.7) / 1.5)), e = f * f * (3 - 2 * f);
  const A = at(...spots[i % 4]), B = at(...spots[(i + 1) % 4]);
  const x = A[0] + (B[0] - A[0]) * e, y = A[1] + (B[1] - A[1]) * e, w = W * .2, h = w * .625;
  planes.forEach((p) => {
    const X = wrap(p.u * W + Math.cos(p.a) * p.s * k * t, -20 * k, W + 20 * k), Y = wrap(p.v * H + Math.sin(p.a) * p.s * k * t, -20 * k, H + 20 * k);
    const inside = Math.abs(X - x) < w / 2 && Math.abs(Y - y) < h / 2;
    drawPlane(g, X, Y, p.a, (inside ? 19 : 9) * k, inside ? '#fff' : '#5c5c5c', inside);
  });
  g.strokeStyle = '#ff9040'; g.lineWidth = 2 * k; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 4); g.stroke();
}

function frame(now) {
  raf = 0;
  if (!map || (current !== 'livesky' && getComputedStyle(canvas).opacity === '0')) return;
  const W = canvas.clientWidth, H = canvas.clientHeight, q = Math.min(2, devicePixelRatio || 1);
  if (canvas.width !== Math.round(W * q) || canvas.height !== Math.round(H * q)) { canvas.width = Math.round(W * q); canvas.height = Math.round(H * q); }
  const g = canvas.getContext('2d');
  g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, W, H);
  scene(g, W, H, 31 + (calm.matches ? 0 : now / 1000));
  if (!calm.matches) start();
}
function start() { if (!raf && map) raf = requestAnimationFrame(frame); }
addEventListener('resize', start);
fetch('/img/map.json').then((x) => x.json()).then((d) => { map = d; start(); }).catch(() => {});
