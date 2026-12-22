// LiveSky: a map of Europe with moving planes and a frame that follows the traffic.
const plane = new Path2D('M 0 -10 C 1 -8 1.5 -6 1.5 -3 L 10 2 L 10 4 L 1.5 1.5 L 1.5 6 L 4 8.5 L 4 10 L 0 9 L -4 10 L -4 8.5 L -1.5 6 L -1.5 1.5 L -10 4 L -10 2 L -1.5 -3 C -1.5 -6 -1 -8 0 -10 Z');
let map, land, size;

const random = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const wrap = (v, a, b) => ((v - a) % (b - a) + (b - a)) % (b - a) + a;
const r = random(5);
const planes = Array.from({ length: 150 }, () => ({ u: r(), v: r(), a: r() * 6.283, s: 4 + r() * 5 }));

function drawPlane(g, x, y, a, px, fill, outline) {
  g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2); g.scale(px / 20, px / 20);
  if (outline) { g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = '#000'; g.stroke(plane); }
  g.fillStyle = fill; g.fill(plane); g.restore();
}

// The frame visits these places on its own: it stays, then glides on. The mouse can take it anywhere,
// and when the mouse leaves, the tour goes on from there.
const SPOTS = [[16.4, 48.2], [2.6, 48.9], [11.2, 44.4], [9, 51.6]], STAY = 3.7, GLIDE = 1.5;
const box = { x: null, y: null, fromX: 0, fromY: 0, next: 1, clock: 0 };
function follow(W, H, at, mouse, dt) {
  const spot = (i) => { const p = at(...SPOTS[i % 4]); return [p[0] / W, p[1] / H]; };
  if (box.x === null) { [box.x, box.y] = spot(0); box.fromX = box.x; box.fromY = box.y; }
  if (mouse) {
    const e = dt ? 1 - Math.exp(-dt * 12) : 1;
    box.x += (mouse.x / W - box.x) * e; box.y += (mouse.y / H - box.y) * e;
    box.fromX = box.x; box.fromY = box.y; box.clock = STAY - 1; // one more second here, then on
    return;
  }
  box.clock += dt;
  const f = Math.max(0, Math.min(1, (box.clock - STAY) / GLIDE)), e = f * f * (3 - 2 * f), to = spot(box.next);
  box.x = box.fromX + (to[0] - box.fromX) * e; box.y = box.fromY + (to[1] - box.fromY) * e;
  if (f === 1) { box.fromX = to[0]; box.fromY = to[1]; box.next++; box.clock = 0; }
}

function draw(g, W, H, t, mouse, dt) {
  const west = -9, east = 32, mercator = (d) => Math.log(Math.tan(Math.PI / 4 + d * Math.PI / 360)) * 180 / Math.PI;
  const s = W / (east - west), mid = mercator(47.9), at = (lon, lat) => [(lon - west) * s, H * .5 - (mercator(lat) - mid) * s];
  if (size !== W + 'x' + H) {
    size = W + 'x' + H; land = new Path2D();
    map.europe.forEach((ring) => { ring.forEach((p, i) => { const q = at(p[0], p[1]); i ? land.lineTo(q[0], q[1]) : land.moveTo(q[0], q[1]); }); land.closePath(); });
  }
  g.fillStyle = '#0e0e0e'; g.fill(land); g.strokeStyle = '#3c3c3c'; g.lineWidth = 1; g.stroke(land);
  follow(W, H, at, mouse, dt);
  const k = Math.max(1, W / 920); // planes and frame grow with the picture
  const x = box.x * W, y = box.y * H, w = W * .2, h = w * .625;
  planes.forEach((p) => {
    const X = wrap(p.u * W + Math.cos(p.a) * p.s * k * t, -20 * k, W + 20 * k), Y = wrap(p.v * H + Math.sin(p.a) * p.s * k * t, -20 * k, H + 20 * k);
    const inside = Math.abs(X - x) < w / 2 && Math.abs(Y - y) < h / 2;
    drawPlane(g, X, Y, p.a, (inside ? 19 : 9) * k, inside ? '#fff' : '#5c5c5c', inside);
  });
  g.strokeStyle = '#ff9040'; g.lineWidth = 2 * k; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 4); g.stroke();
}


export async function livesky(canvas) {
  map = await (await fetch('/img/map.json')).json();
  let last = 0;
  return (t, since, mouse) => {
    const dt = Math.min(.1, Math.max(0, t - last)); last = t;
    const W = canvas.clientWidth, H = canvas.clientHeight, q = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(W * q) || canvas.height !== Math.round(H * q)) { canvas.width = Math.round(W * q); canvas.height = Math.round(H * q); }
    const g = canvas.getContext('2d');
    g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, W, H);
    draw(g, W, H, 31 + t, mouse, dt);
  };
}
