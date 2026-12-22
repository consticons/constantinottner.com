// Postflight: the company from the film, in the dark. Every tile is a file, every plate a department.
// One wrong step (orange) spreads from department to department. Then it all rewinds to that step,
// the step is fixed, and the same work builds up again in white. The mouse lifts the tiles.
import { context, program, fit } from './gl.js';

// ---- the knobs ----
const STORY = [              // when each part starts and ends, in seconds
  ['good', .3, 2.2],         // the first files are fine
  ['wrong', 2.7, 3.2],       // one step goes wrong
  ['spread', 3.7, 9.0],      // the others build on it
  ['rewind', 10.0, 12.3],    // back to the wrong step
  ['fix', 12.9, 13.4],       // it turns white
  ['again', 13.8, 17.0],     // the work runs again
  ['settle', 18.6, 20.4],    // everything sinks back
];
const LENGTH = 21;           // then it starts over
const HEIGHT = 1.35;         // height of the towers
const CLOSE = 24;            // how near the camera goes to the wrong step (plate units across the picture)
const FAR = 50;              // and how far away it is when the whole company is in view
const MOUSE_SIZE = 1.5;      // how wide the mouse lifts the tiles
const MOUSE_HEIGHT = 2.3;

/* ---------- the same company as on the project page ---------- */
const PX = .42, PZ = .46;
const FOLDERS = [
  { name: 'Sales', x: 0, z: 0, cols: 30, n: 900, step: 3, count: 800, from: null },
  { name: 'Legal', x: 15.4, z: 2.4, cols: 20, n: 460, step: 4, count: 402, from: [0, .4] },
  { name: 'Finance', x: .6, z: 19.2, cols: 28, n: 860, step: 5, count: 774, from: [.5, 0] },
  { name: 'Customers', x: 15.2, z: 19.2, cols: 21, n: 420, step: 6, count: 328, from: [0, .4] },
  { name: 'Operations', x: 26.8, z: 4.6, cols: 20, n: 360 },
  { name: 'People', x: 27.2, z: 19.2, cols: 18, n: 270 },
  { name: 'Product', x: 15.4, z: 33.4, cols: 22, n: 330 },
];
const EDGE = 2.9;
const random = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// one row per box: x, z, height, how far it grows | when, kind, tint, chance | width, depth, floor
function boxes() {
  const r = random(11), rows = [];
  FOLDERS.forEach((f, fi) => {
    f.w = f.cols * PX; f.h = Math.ceil(f.n / f.cols) * PZ;
    const extra = fi ? 0 : 13, bag = Array.from({ length: f.n - extra }, (_, i) => i < (f.count || 0));
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    let k = 0;
    for (let i = 0; i < f.n; i++) {
      const c = i % f.cols, w = Math.floor(i / f.cols), x = (c + .5) * PX, z = (w + .5) * PZ;
      const good = !fi && c >= 5 && c < 9 && w >= 8 && w < 11, bad = !fi && c === 8 && w === 14, made = good || bad ? false : bag.pop();
      const ex = fi ? (f.from ? f.from[0] * f.w : 0) : 8.5 * PX, ez = fi ? (f.from ? f.from[1] * f.h : 0) : 14.5 * PZ;
      const d = Math.hypot(x - ex, z - ez) / Math.hypot(Math.max(ex, f.w - ex), Math.max(ez, f.h - ez));
      rows.push([f.x + x, f.z + z, .12 + r() * .22,
        good ? 1.9 - Math.hypot(c - 6.4, (w - 9) * 1.1) * .5 + r() * .16 : bad ? 1.7 : made ? (.45 + (1 - d) * 1.2) * (.45 + r() * .75) : 0,
        good ? .08 + k++ / 12 * .8 : bad ? 1.5 : made ? f.step - 1 + .05 + d * .8 + r() * .1 : 99, good ? 2 : bad ? 3 : made ? 1 : 0, r(), r(), .33, .37, .3]);
    }
  });
  const tiles = rows.length;
  FOLDERS.forEach((f) => { const w = f.w + .8, h = f.h + .5 + EDGE; rows.push([f.x + f.w / 2, f.z - .4 + h / 2, .3, 0, 99, 4, 0, 0, w, h, 0]); });
  return { data: new Float32Array(rows.flat()), tiles, all: rows.length, rows };
}

/* ---------- looking down on the company from one corner ---------- */
const SIN = .56, COS = .83, Q = Math.SQRT1_2;
const VIEW = `
uniform vec4 view; // scale x, scale y, shift x, shift y
vec4 look(vec3 p) {
  float a = (p.x + p.z) * ${Q}, b = (p.z - p.x) * ${Q};
  return vec4((vec2(a, p.y * ${COS} - b * ${SIN}) + view.zw) * view.xy, -(b * ${COS} + p.y * ${SIN}) / 90., 1.);
}
const vec3 ORANGE = vec3(1., .565, .25), WHITE = vec3(.95, .965, 1.);
`;

const BOX = [VIEW + `
layout(location = 0) in vec3 corner; layout(location = 1) in vec3 normal;
layout(location = 2) in vec4 A; layout(location = 3) in vec4 B; layout(location = 4) in vec3 S; layout(location = 5) in float lift;
uniform vec4 story; // good work, orange front, white front, settling
flat out vec3 n, hue; flat out float base, on, plate; out float up; out vec2 uv; out vec2 size;
float grow(float x) { x = clamp(x / .36, 0., 1.) - 1.; return 1. + 2.1 * x * x * x + 1.1 * x * x; }
void main() {
  float kind = B.y, o = 0., w = 0.;
  if (kind == 1. || kind == 3.) { o = grow(story.y - B.x); w = grow(story.z - B.x); }
  if (kind == 2.) w = grow(story.x - B.x);
  float rest = 1. - smoothstep(B.w * .5, B.w * .5 + .5, story.w), g = max(o, w) * rest;
  float h = A.z + A.w * g * ${HEIGHT.toFixed(2)} + lift * ${MOUSE_HEIGHT.toFixed(2)} * (.6 + .4 * B.w);
  plate = kind == 4. ? 1. : 0.; if (kind == 4.) h = A.z;
  gl_Position = look(vec3(A.x + (corner.x - .5) * S.x, S.z + corner.y * h, A.y + (corner.z - .5) * S.y));
  on = clamp(max(g, lift * 1.15), 0., 1.);
  hue = mix(WHITE, ORANGE, clamp(o * (1. - clamp(w * 1.4, 0., 1.)) * rest * 1.5, 0., 1.));
  base = .062 + .075 * B.z * B.z; n = normal; up = corner.y;
  uv = normal.y > .5 ? corner.xz : normal.z > .5 ? corner.xy : corner.zy; size = normal.y > .5 ? S.xy : normal.z > .5 ? vec2(S.x, h) : vec2(S.y, h);
}`, `
flat in vec3 n, hue; flat in float base, on, plate; in float up; in vec2 uv; in vec2 size;
out vec4 color;
void main() {
  float side = n.y > .5 ? 1. : n.z > .5 ? .58 : .32;
  vec3 dark = vec3(base * (n.y > .5 ? 1. : .55 * side + .1));
  vec3 lit = hue * side * (n.y > .5 ? 1. : mix(.06, 1., pow(up, 1.3)));
  vec3 c = mix(dark, lit, on);
  if (plate > .5) {
    vec2 e = min(uv, 1. - uv) * size; float edge = 1. - smoothstep(.0, .09, min(e.x, e.y));
    c = vec3(n.y > .5 ? .03 : .018) + (n.y > .5 ? .2 : .1) * edge;
  }
  color = vec4(c, 1.);
}`];

const SIGN = [VIEW + `
uniform vec4 where; uniform float row; out vec2 uv;
void main() { vec2 c = vec2(gl_VertexID % 2, gl_VertexID / 2); uv = vec2(c.x, (c.y + row) / ${FOLDERS.length}.); gl_Position = look(vec3(where.x + c.x * where.z, .32, where.y + c.y * where.w)); }`, `
uniform sampler2D names; uniform vec3 tone; in vec2 uv; out vec4 color;
void main() { float a = texture(names, uv).r; color = vec4(tone * a, a); }`];

const ARC = [VIEW + `
uniform vec3 from, to; uniform vec4 pen; // drawn so far, width, picture width, picture height
vec4 at(float u) { vec3 p = mix(from, to, u); p.y += sin(u * 3.14159) * (1.5 + .2 * length(to - from)); return look(p); }
void main() {
  float u = float(gl_VertexID / 2) / 48. * pen.x, s = float(gl_VertexID % 2) * 2. - 1.;
  vec4 p = at(u); vec2 d = normalize((at(u + .01).xy - at(u - .01).xy) * pen.zw);
  gl_Position = vec4(p.xy + vec2(-d.y, d.x) * s * pen.y / pen.zw, -.99, 1.);
}`, 'uniform vec3 tone; out vec4 color; void main() { color = vec4(tone, 1.); }'];

const PIN = [VIEW + `
uniform vec3 spot; uniform vec2 much; out vec2 uv; // how big, picture ratio
void main() { vec2 c = vec2(gl_VertexID % 2, gl_VertexID / 2); uv = vec2((c.x - .5) * 2., c.y * 2.7); vec4 p = look(spot); gl_Position = vec4(p.xy + vec2(uv.x, uv.y) * much.x * view.xy, -.995, 1.); }`, `
in vec2 uv; out vec4 color;
void main() {
  vec2 q = uv - vec2(0., 1.75); float ball = length(q) - .82;
  float cone = max(abs(uv.x) - uv.y * .36, uv.y - 1.45), d = min(ball, cone), w = fwidth(uv.x) * 1.2;
  float a = 1. - smoothstep(-w, w, d); if (a < .01) discard;
  float light = ball < .0 ? .74 + .3 * smoothstep(1.2, 0., length(q - vec2(-.28, .34))) : .62 + .2 * uv.x;
  color = vec4(vec3(.97, .98, 1.) * light * a, a);
}`];

export async function postflight(canvas) {
  const gl = context(canvas, { antialias: true, depth: true }), { data, tiles, all, rows } = boxes();
  const box = program(gl, ...BOX), sign = program(gl, ...SIGN), arc = program(gl, ...ARC), pin = program(gl, ...PIN);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 1); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  // one box with the three sides that can be seen
  const quad = (o, a, b, n) => [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]].flatMap(([i, j]) => [...o.map((v, k) => v + a[k] * i + b[k] * j), ...n]);
  const shape = [...quad([0, 1, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0]), ...quad([0, 0, 1], [1, 0, 0], [0, 1, 0], [0, 0, 1]), ...quad([0, 0, 0], [0, 0, 1], [0, 1, 0], [-1, 0, 0])];
  const field = gl.createVertexArray(), none = gl.createVertexArray(), lift = new Float32Array(all), lifted = gl.createBuffer();
  const attribute = (l, size, stride, offset, each) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride, offset); gl.vertexAttribDivisor(l, each); };
  gl.bindVertexArray(field);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(shape), gl.STATIC_DRAW); attribute(0, 3, 24, 0, 0); attribute(1, 3, 24, 12, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); attribute(2, 4, 44, 0, 1); attribute(3, 4, 44, 16, 1); attribute(4, 3, 44, 32, 1);
  gl.bindBuffer(gl.ARRAY_BUFFER, lifted); gl.bufferData(gl.ARRAY_BUFFER, lift, gl.DYNAMIC_DRAW); attribute(5, 1, 4, 0, 1);

  // the names of the departments, painted on the front of their plates
  await document.fonts.load('600 40px Inter');
  const paint = document.createElement('canvas'), LINE = 128; paint.width = 1024; paint.height = LINE * FOLDERS.length;
  const x = paint.getContext('2d'); x.fillStyle = '#fff'; x.textBaseline = 'middle';
  FOLDERS.forEach((f, i) => { const s = LINE / 2.5; x.save(); x.scale(1024 / (f.w * s), 1); x.font = '600 88px Inter, Arial, sans-serif'; x.letterSpacing = '-2px'; x.fillText(f.name, 6, LINE * (i + .53), f.w * s - 12); x.restore(); });
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paint); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);

  const time = Object.fromEntries(STORY.map(([k, a, b]) => [k, [a, b]]));
  const ease = (v) => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); }, clamp = (v) => Math.min(1, Math.max(0, v)), mix = (a, b, v) => a + (b - a) * v;
  const wrong = rows.find((q) => q[5] === 3), first = [6.9 * PX, 9.5 * PZ];
  const stops = FOLDERS.slice(1, 4).map((f) => ({ step: f.step, at: [f.x + f.w / 2, 2.1, f.z + f.h / 2] }));
  let last = 0;

  return (t, since, mouse) => {
    const [w, h] = fit(gl), s = since % LENGTH, part = (k) => clamp((s - time[k][0]) / (time[k][1] - time[k][0])), dt = Math.min(.05, Math.max(0, t - last)); last = t;
    const wide = canvas.clientWidth > 600, between = (a, b) => ease((s - a) / (b - a));
    // the camera: near the first step, out while it spreads, back in while it rewinds, out again
    const near = 1 - between(3.6, 7.6) + between(time.rewind[0] + .3, time.rewind[1] + .3) * .8 - between(time.again[0], time.again[1] - .4) * .8 + between(time.settle[0] + .5, LENGTH - .1);
    const far = wide ? [20.4, -1.2] : [22.8, -.9], spot = [(wrong[0] + wrong[1]) * Q + (wide ? .6 : 0), .9 * COS - (wrong[1] - wrong[0]) * Q * SIN];
    const units = (wide ? FAR : 47.5) * Math.pow(CLOSE / FAR, near), n = (1 - units / FAR) / (1 - CLOSE / FAR), k = 2 / units;
    const view = [k, k * w / h, -mix(far[0], spot[0], n), -mix(far[1], spot[1], n)];

    // the story: how far the orange and the white work have come (steps 1.3 to 6.35)
    const good = part('good') * 1.3, spread = part('spread'), orange = mix(1.3, 1.95, part('wrong')) + 4.4 * mix(spread, ease(spread), .5) * (1 - ease(part('rewind')));
    const again = part('again'), white = mix(1.3, 1.95, part('fix')) + 4.4 * mix(again, ease(again), .5), settle = part('settle'), stay = 1 - ease(settle * 1.6);

    // the mouse lifts the tiles, and they sink back slowly
    let mx = 1e3, mz = 1e3;
    if (mouse) { const a = (mouse.x / canvas.clientWidth * 2 - 1) / view[0] - view[2], v = (1 - mouse.y / canvas.clientHeight * 2) / view[1] - view[3], b = (.9 * COS - v) / SIN; mx = (a - b) * Q; mz = (a + b) * Q; }
    for (let i = 0; i < tiles; i++) {
      const dx = data[i * 11] - mx, dz = data[i * 11 + 1] - mz, to = Math.exp(-(dx * dx + dz * dz) / (2 * MOUSE_SIZE * MOUSE_SIZE));
      lift[i] += (to - lift[i]) * (1 - Math.exp(-dt * (to > lift[i] ? 11 : 2.4)));
    }

    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND);
    gl.useProgram(box.p); gl.bindVertexArray(field); gl.bindBuffer(gl.ARRAY_BUFFER, lifted); gl.bufferSubData(gl.ARRAY_BUFFER, 0, lift);
    gl.uniform4f(box.u('view'), ...view); gl.uniform4f(box.u('story'), good, orange, white, settle);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 18, all);

    gl.bindVertexArray(none); gl.enable(gl.BLEND);
    gl.useProgram(sign.p); gl.uniform4f(sign.u('view'), ...view);
    FOLDERS.forEach((f, i) => {
      const o = f.step ? clamp((orange - f.step + .9) / .5) * stay : 0, v = f.step ? clamp((white - f.step + .9) / .5) * stay : 0, g = .3;
      gl.uniform4f(sign.u('where'), f.x, f.z + f.h + .22, f.w, 2.5); gl.uniform1f(sign.u('row'), i);
      gl.uniform3f(sign.u('tone'), mix(mix(g, 1, o), .95, v), mix(mix(g, .565, o), .965, v), mix(mix(g, .25, o), 1, v));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });

    // the agents: one pin each, and a line for what they hand over
    const move = ease((s - time.good[1]) / .5), high = mix(.7 + 2.2 * ease(part('good')), .75 + 2.25 * ease(part('wrong')), move) + (move - move * move) * 3, home = [mix(first[0], wrong[0], move), high, mix(first[1], wrong[1], move)];
    const reach = (step) => clamp((Math.max(orange, white) - step + 1.25) / .42) * stay;
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(arc.p); gl.uniform4f(arc.u('view'), ...view); gl.uniform3f(arc.u('from'), wrong[0], 2.9, wrong[1]);
    const px = Math.max(1, w / 900);
    gl.uniform3f(arc.u('tone'), .9, .92, .95);
    stops.forEach(({ step, at }) => { const u = ease(reach(step)); if (u <= 0) return; gl.uniform3f(arc.u('to'), ...at); gl.uniform4f(arc.u('pen'), u, 1.5 * px, w, h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 98); });
    gl.useProgram(pin.p); gl.uniform4f(pin.u('view'), ...view);
    const pop = (v) => { v = clamp(v) - 1; return 1 + 2.4 * v * v * v + 1.4 * v * v; };
    [[home, pop(s / .4) * stay], ...stops.map(({ step, at }) => [at, pop((reach(step) - .75) * 4)])].forEach(([at, size]) => {
      if (size <= .01) return; gl.uniform3f(pin.u('spot'), ...at); gl.uniform2f(pin.u('much'), .78 * size, w / h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
    gl.enable(gl.DEPTH_TEST);
  };
}
