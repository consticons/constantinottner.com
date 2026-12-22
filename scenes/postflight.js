// Postflight: every tile is a file. An orange wave of towers builds up and moves through the field,
// then a white one follows from the same place and puts everything right.
import { context, program, fit } from './gl.js';

// ---- the knobs ----
const ROUND = 9;          // seconds from one orange wave to the next
const SPEED = 6.2;        // tiles per second
const ORANGE_WIDTH = 12;  // how many tiles deep the wave is
const WHITE_WIDTH = 12;
const WHITE_DELAY = 21;   // how many tiles the white wave starts behind the orange one
const HEIGHT = 7;         // tallest towers, in tiles
const TOWERS = 0.36;      // share of the tiles that grow
const TILES = 74;         // tiles along one side of the field
const TILE = 0.0172;      // size of a tile, compared to the picture

const VERTEX = `
in vec3 corner; in vec3 normal; in vec2 face;
uniform vec2 aspect; uniform float t, zoom; uniform vec2 shift;
flat out vec3 n; out vec2 uv; out float up, tall; out vec2 mixes; out vec2 at;
const float N = ${TILES}.;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
// 0 outside the wave, 1 in the middle: grows quickly at the front, sinks slowly behind it
float wave(float d, float width) { float a = d / width; return smoothstep(0., .28, a) * (1. - smoothstep(.42, 1., a)); }
void main() {
  vec2 id = vec2(gl_InstanceID % ${TILES}, gl_InstanceID / ${TILES});
  float r = hash(id + 7.), grow = step(1. - ${TOWERS.toFixed(2)}, .55 * noise(id * .27 + 3.) + .6 * r), own = .16 + .84 * pow(hash(id * 1.7 + 41.), 1.5);
  float o = 0., w = 0.;
  for (int k = 0; k < 4; k++) {
    float round_ = floor(t / ${ROUND.toFixed(2)}) - float(k), age = t - round_ * ${ROUND.toFixed(2)};
    vec2 from = N * (.5 + .17 * (vec2(hash(vec2(round_, 3.)), hash(vec2(round_, 9.))) * 2. - 1.));
    float d = age * ${SPEED.toFixed(2)} - length(id - from) - 2.5 * r;
    o = max(o, wave(d, ${ORANGE_WIDTH.toFixed(1)})); w = max(w, wave(d - ${WHITE_DELAY.toFixed(1)}, ${WHITE_WIDTH.toFixed(1)}));
  }
  float h = .1 + .16 * hash(id + 19.) + grow * own * max(o, w) * ${HEIGHT.toFixed(2)};
  vec3 p = vec3(id.x - N * .5, 0., id.y - N * .5) + vec3(corner.x * .86 + .07, corner.y * h, corner.z * .86 + .07);
  // looking down on the field from one corner
  float a = (p.x - p.z) * .7071, b = (p.x + p.z) * .7071;
  vec2 s = vec2(a, p.y * .84 - b * .545) * ${TILE.toFixed(4)} * zoom;
  gl_Position = vec4((s + shift) * aspect * 2., -(b * .84 + p.y * .545) / N * .8, 1.);
  n = normal; uv = face; up = corner.y; tall = h; at = s; mixes = grow * vec2(o, w);
}`;

const FRAGMENT = `
flat in vec3 n; in vec2 uv; in float up, tall; in vec2 mixes; in vec2 at;
out vec4 color;
const vec3 ORANGE = vec3(1., .565, .25), WHITE = vec3(.95, .965, 1.);
void main() {
  float on = smoothstep(.02, .5, max(mixes.x, mixes.y));
  vec3 hue = mix(WHITE, ORANGE, smoothstep(-.12, .12, mixes.x - mixes.y));
  float side = n.y > .5 ? 1. : n.x > .5 ? .30 : .56;
  // towers glow at the top and disappear in the dark towards the floor
  float fall = n.y > .5 ? 1. : pow(up, 1.35);
  vec3 lit = hue * side * mix(.05, 1., fall);
  vec2 e = min(uv, 1. - uv) / fwidth(uv);
  float edge = 1. - smoothstep(.4, 1.5, min(e.x, e.y));
  vec3 dark = vec3(n.y > .5 ? .052 : .03) + edge * (n.y > .5 ? .125 : .05);
  vec3 c = mix(dark, lit, on);
  c *= 1. - smoothstep(.36, .6, length(at * vec2(1., 1.35)));
  color = vec4(c, 1.);
}`;

export async function postflight(canvas) {
  const gl = context(canvas, { antialias: true, depth: true });
  const { p, u } = program(gl, VERTEX, FRAGMENT);
  // one box without its hidden sides: top, right and left
  const quad = (o, a, b, n) => [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]].flatMap(([i, j]) => [...o.map((v, k) => v + a[k] * i + b[k] * j), ...n, i, j]);
  const box = [...quad([0, 1, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0]), ...quad([1, 0, 0], [0, 0, 1], [0, 1, 0], [1, 0, 0]), ...quad([0, 0, 1], [1, 0, 0], [0, 1, 0], [0, 0, 1])];
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(box), gl.STATIC_DRAW);
  [['corner', 3, 0], ['normal', 3, 12], ['face', 2, 24]].forEach(([name, size, offset]) => { const l = gl.getAttribLocation(p, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 32, offset); });
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 1);
  return (t) => {
    const [w, h] = fit(gl), wide = canvas.clientWidth > 600;
    gl.uniform2f(u('aspect'), 1, w / h);
    gl.uniform1f(u('zoom'), wide ? 1 : 1.25);
    gl.uniform2f(u('shift'), wide ? .06 : 0, -.02);
    gl.uniform1f(u('t'), t + 60);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 18, TILES * TILES);
  };
}
