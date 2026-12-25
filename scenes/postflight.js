// Postflight: a planet of blocks. A white field opens, one stone in it is wrong. It sends a small signal,
// and then everything around it turns orange. The view goes back to that one stone, it is fixed,
// and the whole planet turns white at once. Drag turns the planet, blocks stand up under the mouse.
import { context, program, fit } from './gl.js?v=b0c79f99';

// ---- the knobs ----
const STORY = {              // when each part starts and ends, in seconds
  open: [.3, 1.7],           // the white field opens
  wrong: [1.9, 2.3],         // one stone in it turns orange
  signal: [2.4, 5.0],        // it sends its small signal
  spread: [4.2, 7.6],        // everything turns orange
  back: [7.7, 9.3],          // back to the stone, the rest steps back
  fix: [9.7, 10.05],         // the stone is fixed
  white: [10.1, 11.9],       // and everything turns white
  rest: [15.6, 17.2],        // the planet goes dark
};
const LENGTH = 17.6;         // then it starts over
const BLOCKS = 2900;
const FIELD = .50;           // size of the first white field (radians)
const SIGNAL = .30;          // how far the signal reaches (radians)
const ROUGH = .46;           // how uneven the orange planet is
const CREST = .62;           // height of the white wave
const CLOSE = 1.30;          // how near the view goes to the stone
const MOUSE_SIZE = .13, MOUSE_HEIGHT = .75;

const STONE = [-.10, .25, .96], R = 3.9, STEP = Math.PI * (3 - Math.sqrt(5));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (v) => { v = clamp(v); return v * v * (3 - 2 * v); }, mix = (a, b, v) => a + (b - a) * v;
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
const cloud = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 7, y * 2.1) * .3 + noise(x * 4.3, y * 4.3 + 3) * .15;

function planet() {
  const l = Math.hypot(...STONE), dirs = Array.from({ length: BLOCKS }, (_, i) => { const y = 1 - 2 * (i + .5) / BLOCKS, r = Math.sqrt(1 - y * y); return [Math.cos(STEP * i) * r, y, Math.sin(STEP * i) * r]; });
  const near = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], goal = STONE.map((v) => v / l), stone = dirs.reduce((b, p, i) => near(p, goal) > near(dirs[b], goal) ? i : b, 0), centre = dirs[stone];
  // for every block: how far from the stone, when the orange arrives, and a chance
  const far = dirs.map((p) => Math.acos(clamp(near(p, centre), -1, 1))), late = dirs.map((p, i) => far[i] * (.7 + .75 * cloud(p[0] * 2.4 + 9, p[1] * 2.4 + p[2] * 1.7 + 5))), last = Math.max(...late);
  return { dirs, stone, centre, data: new Float32Array(dirs.flatMap((p, i) => [...p, i === stone ? 0 : far[i], late[i] / last, hash(i, 3), i === stone ? 1 : 0])) };
}

const BLOCK = [`
layout(location = 0) in vec3 corner; layout(location = 1) in vec3 normal;
layout(location = 2) in vec3 dir; layout(location = 3) in vec4 info; layout(location = 4) in float lift; // info: distance, arrival, chance, stone
uniform mat4 view; uniform float open, orange, white, quiet, dark, pulse, press; uniform vec2 seed; // seed: stone orange, stone white
out vec3 n, w; flat out vec3 hue; flat out float on; out float up;
const vec3 ORANGE = vec3(1., .565, .25), WHITE = vec3(.95, .965, 1.);
vec3 turn(vec3 v) { vec4 q = normalize(vec4(dir.z, 0., -dir.x, 1.0001 + dir.y)); return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
float rise(float v) { v = clamp(v, 0., 1.) - 1.; return 1. + 2.3 * v * v * v + 1.3 * v * v; }
void main() {
  float d = info.x, chance = info.z, stone = info.w, width = .205;
  float a = rise((open * ${(FIELD + .22).toFixed(2)} - d) / .2) * (1. - smoothstep(${(FIELD - .035).toFixed(3)}, ${(FIELD + .035).toFixed(3)}, d + (chance - .5) * .09));
  float o = clamp((orange - info.y) / .09, 0., 1.), v = clamp((white - d) / .22, 0., 1.);
  float crest = exp(-pow((white - d - .16) / .17, 2.)) * step(.001, white);
  float ripple = exp(-pow((pulse - d) / .055, 2.)) * smoothstep(${SIGNAL.toFixed(2)}, .06, d) * step(.001, pulse);
  float h = .16 + .08 * chance * (1. - max(a, v)) + .10 * max(a, v) + (1. - v) * o * (.10 + ${ROUGH.toFixed(2)} * chance * chance) + crest * ${CREST.toFixed(2)} * (.75 + .5 * chance) + ripple * .07;
  vec3 c = mix(vec3(.062 + .07 * chance * chance), WHITE, clamp(a, 0., 1.));
  c = mix(c, ORANGE * mix(1., .40, quiet), o); c = mix(c, WHITE, v); on = max(max(a, o), v);
  if (stone > .5) { width = .235; h = .26 + .30 * seed.x * (1. - v) - .30 * press; c = mix(mix(c, ORANGE * 1.06, seed.x), vec3(1.), seed.y); on = max(on, max(seed.x, seed.y)); }
  float life = 1. - dark; c = mix(vec3(.062 + .07 * chance * chance), c, life); h = mix(.16 + .08 * chance, h, life); on *= life;
  float touch = lift * (1. - on); c = mix(c, WHITE, touch * .95); h += lift * ${MOUSE_HEIGHT.toFixed(2)}; on = max(on, lift);
  vec3 p = turn(corner * vec3(width, h, width)); w = dir * ${R.toFixed(1)} + p; n = turn(normal); hue = c; up = corner.y;
  gl_Position = view * vec4(w, 1.);
}`, `
in vec3 n, w; flat in vec3 hue; flat in float on; in float up; uniform vec3 eye, key; out vec4 color;
void main() {
  vec3 m = normalize(n), e = normalize(eye - w), r = normalize(w);
  float light = max(dot(m, key), 0.), sky = m.y * .5 + .5, body = .80 + .20 * smoothstep(-.5, .8, dot(r, key));
  float shine = pow(max(dot(m, normalize(key + e)), 0.), 44.) * .10 * on, edge = mix(.22, 1., pow(up, 1.4));
  color = vec4(hue * (.20 + .16 * sky + .76 * light) * body * mix(1., edge, .35 + .65 * on) * 1.06 + shine, 1.);
}`];

// the signal: fine circles that float over the stone and fade out early
const RING = [`
uniform mat4 view; uniform vec3 x, y, z, eye; uniform float size, thick;
void main() {
  float a = float(gl_VertexID / 2) / 96. * 6.283185, s = float(gl_VertexID % 2) * 2. - 1., q = size + s * thick;
  vec3 p = (z * cos(q) + (x * cos(a) + y * sin(a)) * sin(q)) * ${(R + .62).toFixed(2)}; gl_Position = view * vec4(p, 1.);
}`, 'uniform vec4 tone; out vec4 color; void main() { color = vec4(tone.rgb * tone.a, tone.a); }'];

export async function postflight(canvas) {
  const gl = context(canvas, { antialias: true, depth: true }), { dirs, centre, data } = planet(), block = program(gl, ...BLOCK), ring = program(gl, ...RING);
  gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 1); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const quad = (o, a, b, n) => [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]].flatMap(([i, j]) => [...o.map((v, k) => v + a[k] * i + b[k] * j), ...n]);
  const shape = [...quad([-.5, 1, -.5], [1, 0, 0], [0, 0, 1], [0, 1, 0]), ...[0, 1].flatMap((s) => [...quad([-.5, 0, s - .5], [1, 0, 0], [0, 1, 0], [0, 0, s * 2 - 1]), ...quad([s - .5, 0, -.5], [0, 0, 1], [0, 1, 0], [s * 2 - 1, 0, 0])])];
  const field = gl.createVertexArray(), none = gl.createVertexArray(), lift = new Float32Array(BLOCKS), lifted = gl.createBuffer();
  const attribute = (l, size, stride, offset, each) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride, offset); gl.vertexAttribDivisor(l, each); };
  gl.bindVertexArray(field);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(shape), gl.STATIC_DRAW); attribute(0, 3, 24, 0, 0); attribute(1, 3, 24, 12, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); attribute(2, 3, 28, 0, 1); attribute(3, 4, 28, 12, 1);
  gl.bindBuffer(gl.ARRAY_BUFFER, lifted); gl.bufferData(gl.ARRAY_BUFFER, lift, gl.DYNAMIC_DRAW); attribute(4, 1, 4, 0, 1);

  const rx = [centre[2], 0, -centre[0]].map((v) => v / Math.hypot(centre[0], centre[2])), ry = [centre[1] * rx[2] - centre[2] * rx[1], centre[2] * rx[0] - centre[0] * rx[2], centre[0] * rx[1] - centre[1] * rx[0]];
  const facing = [Math.atan2(centre[0], centre[2]) * 57.2958, Math.asin(centre[1]) * 57.2958];
  const hold = { a: 0, b: 0, va: 0, idle: 9, x: 0, y: 0 }; let last = 0, was = Infinity;

  return (t, since = 0, mouse = null, hand = null) => {
    const [W, H] = fit(gl), dt = clamp(t - last, 0, .05), wide = canvas.clientWidth > 600, s = since % LENGTH; last = t;
    if (since < was) Object.assign(hold, { a: 0, b: 0, va: 0, idle: 9 }); was = since;
    const part = (k) => clamp((s - STORY[k][0]) / (STORY[k][1] - STORY[k][0])), between = (a, b) => ease((s - a) / (b - a));

    // the hand turns the planet. Let go, and it swings on, waits, and joins the story again
    if (hand?.down) { hold.a -= hand.dx * .34; hold.b = clamp(hold.b + hand.dy * .28, -75, 60); hold.va = mix(hold.va, dt ? -hand.dx * .34 / dt : 0, .35); hold.idle = 0; }
    else { hold.idle += dt; hold.a += hold.va * dt; hold.va *= Math.exp(-dt * 2.6); if (hold.idle > 3) { const e = 1 - Math.exp(-dt * 1.3), home = Math.round(hold.a / 360) * 360; hold.a += (home - hold.a) * e; hold.b -= hold.b * e; } }
    const soft = 1 - Math.exp(-dt * 3), mx = mouse && !hand?.down ? mouse.x / canvas.clientWidth * 2 - 1 : 0, my = mouse && !hand?.down ? 1 - mouse.y / canvas.clientHeight * 2 : 0; hold.x += (mx - hold.x) * soft; hold.y += (my - hold.y) * soft;

    // the view: at the stone, away with the orange, back to the stone, slowly along the white planet
    const away = between(4.6, 7.6) * (1 - ease(part('back'))), drift = between(STORY.white[0] + .3, STORY.rest[1] - .6) - between(STORY.rest[0] + .6, LENGTH);
    const near = 1 - between(4.3, 6.4) + ease(part('back')) - between(STORY.white[0], STORY.white[1] - .3) + between(STORY.rest[0] + .3, LENGTH);
    const az = (facing[0] + 4 + away * 78 + drift * 80 + hold.a - hold.x * 13) / 57.2958, el = clamp(facing[1] - 1 - away * 6 + hold.b + hold.y * 10, -80, 80) / 57.2958;
    const f = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)], r = [Math.cos(az), 0, -Math.sin(az)], u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
    const far = 40, dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], tall = wide ? 11.8 : 11, sy = 2 * far / tall * mix(1, CLOSE, near), sx = sy * H / W, ox = wide ? .04 : 0, n = 30, z = 50;
    const A = [...r, 0], B = [...u, 0], C = [...f, -far], view = []; for (let i = 0; i < 4; i++) view.push(A[i] * sx - C[i] * ox, B[i] * sy, -C[i] * (z + n) / (z - n) - (i === 3 ? 2 * z * n / (z - n) : 0), -C[i]);
    const eye = f.map((v) => v * far), q = az - .85, key = [Math.sin(q) * .60, .66, Math.cos(q) * .66], l = Math.hypot(...key); key.forEach((v, i) => { key[i] = v / l; });

    // blocks stand up under the mouse and sink back slowly
    const ratio = canvas.clientHeight / canvas.clientWidth, px = mouse ? mouse.x / canvas.clientWidth * 2 - 1 : 0, py = mouse ? 1 - mouse.y / canvas.clientHeight * 2 : 0, fast = 1 - Math.exp(-dt * 11), slow = 1 - Math.exp(-dt * 2.6), size = MOUSE_SIZE * (wide ? 1 : 1.4);
    for (let i = 0; i < BLOCKS; i++) {
      let to = 0; if (mouse) { const p = dirs[i]; if (dot(p, f) > .12) { const w = far - dot(p, f) * R, a = dot(p, r) * R * sx / w + ox - px, b = (dot(p, u) * R * sy / w - py) * ratio; to = Math.exp(-(a * a + b * b) / (size * size)); } }
      lift[i] += (to - lift[i]) * (to > lift[i] ? fast : slow);
    }

    const spread = part('spread'), white = part('white'), beat = (since0) => { const v = (s - since0) / 1.5; return v > 0 && v < 1 ? v : 0; };
    const beats = [0, .55, 1.1].map((v) => beat(STORY.signal[0] + v)).concat([0, .5].map((v) => beat(STORY.back[1] - .75 + v))), first = Math.max(...beats);
    gl.disable(gl.BLEND); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(block.p); gl.bindVertexArray(field); gl.bindBuffer(gl.ARRAY_BUFFER, lifted); gl.bufferSubData(gl.ARRAY_BUFFER, 0, lift);
    gl.uniformMatrix4fv(block.u('view'), false, view); gl.uniform3f(block.u('eye'), ...eye); gl.uniform3f(block.u('key'), ...key);
    const set = { open: ease(part('open')) + (part('open') === 1 ? 1 : 0), orange: 1.09 * Math.pow(spread, 1.7), white: 3.6 * Math.pow(white, 1.55), quiet: ease(part('back')) * (1 - .7 * between(STORY.white[0], STORY.white[0] + .6)), dark: ease(part('rest')), pulse: first * SIGNAL * 1.25, press: Math.sin(Math.PI * part('fix')) };
    for (const k in set) gl.uniform1f(block.u(k), set[k]);
    gl.uniform2f(block.u('seed'), ease(part('wrong')), ease(part('fix') * 1.6 - .5));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 30, BLOCKS);

    gl.enable(gl.BLEND); gl.useProgram(ring.p); gl.bindVertexArray(none); gl.uniformMatrix4fv(ring.u('view'), false, view); gl.uniform3f(ring.u('x'), ...rx); gl.uniform3f(ring.u('y'), ...ry); gl.uniform3f(ring.u('z'), ...centre);
    for (const v of beats) {
      if (!v) continue;
      gl.uniform1f(ring.u('size'), .045 + (SIGNAL - .045) * (1 - Math.pow(1 - v, 1.8))); gl.uniform1f(ring.u('thick'), .0042 * (1.2 - .5 * v));
      gl.uniform4f(ring.u('tone'), 1, .53, .2, Math.min(1, v * 7) * Math.pow(1 - v, 1.5) * .95); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 194);
    }
  };
}
