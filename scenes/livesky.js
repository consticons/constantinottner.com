// LiveSky: the Atlantic from Mexico to Europe, planes on real routes and a frame that follows the traffic.
const plane = new Path2D('M 0 -10 C 1 -8 1.5 -6 1.5 -3 L 10 2 L 10 4 L 1.5 1.5 L 1.5 6 L 4 8.5 L 4 10 L 0 9 L -4 10 L -4 8.5 L -1.5 6 L -1.5 1.5 L -10 4 L -10 2 L -1.5 -3 C -1.5 -6 -1 -8 0 -10 Z');
let map, land, border, states, size;

// The flights in img/map.json are real routes (OpenFlights): from, to, distance to the side, start, share of the route per second.
const rad = Math.PI / 180, mercator = (d) => Math.log(Math.tan(Math.PI / 4 + d * rad / 2)) / rad;
const point = (lon, lat) => [Math.cos(lat * rad) * Math.cos(lon * rad), Math.cos(lat * rad) * Math.sin(lon * rad), Math.sin(lat * rad)];
let flights;
const prepare = ([lon, lat, lon2, lat2, side, start, pace]) => {
  const a = point(lon, lat), b = point(lon2, lat2), w = Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
  const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]].map((v) => v / Math.sin(w));
  return { a, b, w, n, side, start, pace };
};
// where a flight is at f (0 start, 1 landing), along the great circle
function where(p, f) {
  const u = Math.sin((1 - f) * p.w) / Math.sin(p.w), v = Math.sin(f * p.w) / Math.sin(p.w), o = p.side * Math.sin(Math.PI * f);
  const x = p.a[0] * u + p.b[0] * v + p.n[0] * o, y = p.a[1] * u + p.b[1] * v + p.n[1] * o, z = p.a[2] * u + p.b[2] * v + p.n[2] * o;
  return [Math.atan2(y, x) / rad, Math.atan2(z, Math.hypot(x, y)) / rad];
}

function drawPlane(g, x, y, a, px, fill, outline) {
  g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2); g.scale(px / 20, px / 20);
  if (outline) { g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = '#000'; g.stroke(plane); }
  g.fillStyle = fill; g.fill(plane); g.restore();
}

// The frame visits these places on its own: it stays, then glides on. The mouse can take it anywhere,
// and when the mouse leaves, the tour goes on from there.
const SPOTS = [[-74, 40.3], [-90, 21.5], [-40, 46], [-80, 27]], STAY = 3.7, GLIDE = 1.5;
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

const WEST = -126, EAST = -2, MIDDLE = 28; // the part of the world in the picture
function draw(g, W, H, t, mouse, dt) {
  const s = W / (EAST - WEST), mid = mercator(MIDDLE), at = (lon, lat) => [(lon - WEST) * s, H * .5 - (mercator(lat) - mid) * s];
  if (size !== W + 'x' + H) {
    size = W + 'x' + H;
    const path = (list, close) => { const p = new Path2D(); list.forEach((line) => { line.forEach((c, i) => { const q = at(c[0], c[1]); i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]); }); if (close) p.closePath(); }); return p; };
    land = path(map.land, true); border = path(map.border); states = path(map.states);
  }
  g.fillStyle = '#0e0e0e'; g.fill(land); g.lineWidth = 1;
  g.strokeStyle = '#242424'; g.stroke(states); g.strokeStyle = '#3c3c3c'; g.stroke(border); g.stroke(land);
  follow(W, H, at, mouse, dt);
  const small = W < 600, k = small ? .62 : Math.max(1, W / 920); // planes and frame grow with the picture, phones get fewer and smaller ones
  const x = box.x * W, y = box.y * H, w = W * (small ? .27 : .2), h = w * .625;
  flights.forEach((p, i) => {
    if (small && i % 5 > 2) return;
    const f = (p.start + p.pace * t) % 1, here = where(p, f), next = where(p, f + .002), [X, Y] = at(...here);
    if (X < -20 * k || X > W + 20 * k || Y < -20 * k || Y > H + 20 * k) return;
    const [X2, Y2] = at(...next), inside = Math.abs(X - x) < w / 2 && Math.abs(Y - y) < h / 2;
    g.globalAlpha = Math.min(1, Math.min(f, 1 - f) * p.w / rad / 1.2); // take off and land softly
    drawPlane(g, X, Y, Math.atan2(Y2 - Y, X2 - X), (inside ? 19 : 9) * k, inside ? '#fff' : '#5c5c5c', inside);
  });
  g.globalAlpha = 1;
  g.strokeStyle = '#ff9040'; g.lineWidth = Math.max(1.5, 2 * k); g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 4); g.stroke();
}

export async function livesky(canvas) {
  map = await (await fetch('/img/map.json?v=144218a4')).json(); flights = map.flights.map(prepare);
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
