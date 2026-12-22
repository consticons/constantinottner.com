// Redline: orange and white streams chase each other through the real pipes of the plant.
// When an orange stream reaches a machine, the machine lights up and rings spread over the floor.
import { context, program, fit, texture } from './gl.js';

// ---- the knobs ----
const SPEED = 3.4;        // metres per second
const ORANGE_TAIL = 9.5;  // length of the orange stream, in metres
const WHITE_TAIL = 6.5;
const WHITE_GAP = 10.5;   // how far the white stream follows behind the orange one
const RING_TIME = 3.6;    // seconds until the rings are gone
const RING_SIZE = 4.6;    // metres
const PLANT = 0.42;       // brightness of the dark plant
// The streams repeat every 20 metres. The flow map is baked for this length.
const PERIOD = 20;

// Machines: position on the floor (x, z), centre in the picture (px), where on the way the stream arrives
const MACHINES = [
  [-11.3, 5, 422, 802, 71.2], // P-201, condenser pump
  [-5.6, 5.2, 752, 687, 16.7], // CH-101, chiller
  [0.6, 5.2, 1074, 579, 22.8], // CH-102, chiller
  [-5.6, -6.4, 435, 330, 49.8], // CT-102, cooling tower
  [-10.6, -6.4, 175, 401, 54.6], // CT-101, cooling tower
  [6.6, 6.3, 1396, 519, 27.2], // P-101B, chilled water pump
  [12.2, 4.9, 1590, 375, 54.8], // HALL-1, server racks
  [0.2, -6.2, 719, 220, 82.2], // T-101, buffer tank
];
const PLANT_W = 1780, PLANT_H = 920;

const FRAGMENT = `
uniform sampler2D plant, flow;
uniform vec2 size;
uniform vec4 place;               // where the plant sits: x, y, scale
uniform float t;
uniform vec4 machine[${MACHINES.length}]; // floor x, floor z, seconds since the stream arrived, on or off
uniform vec2 centre[${MACHINES.length}];
out vec4 color;
const vec2 P = vec2(${PLANT_W}., ${PLANT_H}.);
const vec3 ORANGE = vec3(1., .565, .25), WHITE = vec3(.96, .975, 1.);
const mat3 FLOOR = mat3(.0199371, .0128642, 3.41599e-11, -.0245306, .0403012, .000628204, -4.85708, -32.3124, 1.);

float part(vec2 p, float row) { return texture(plant, vec2(p.x / P.x, (clamp(p.y, 2., P.y - 2.) / P.y + row) / 3.)).r; }

// one stream: soft front, bright head, long fading tail
float comet(float d, float tail) { d = mod(d, ${PERIOD}.); return pow(max(0., 1. - d / tail), 1.7) + .9 * smoothstep(${PERIOD}. - .5, ${PERIOD}., d); }
vec2 streams(float s) { float d = t * ${SPEED.toFixed(2)} - s; return vec2(comet(d, ${ORANGE_TAIL.toFixed(2)}), comet(d - ${WHITE_GAP.toFixed(2)}, ${WHITE_TAIL.toFixed(2)}) * .92); }

vec3 pipeAt(ivec2 p) { // orange, white, pipe
  if (p.x < 0 || p.y < 0 || p.x >= ${PLANT_W} || p.y >= ${PLANT_H}) return vec3(0.);
  vec3 f = texelFetch(flow, p, 0).rgb;
  if (f.b == 0.) return vec3(0.);
  return vec3(streams((f.r * 255. * 256. + f.g * 255.) / 65535. * 128.), 1.) * f.b;
}
vec3 pipe(vec2 p) {
  p -= .5; ivec2 i = ivec2(floor(p)); vec2 f = fract(p);
  return mix(mix(pipeAt(i), pipeAt(i + ivec2(1, 0)), f.x), mix(pipeAt(i + ivec2(0, 1)), pipeAt(i + ivec2(1, 1)), f.x), f.y);
}

void main() {
  vec2 p = (vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) - place.xy) / place.z;
  vec3 c = vec3(0.);
  bool inside = p.x > 0. && p.y > 0. && p.x < P.x && p.y < P.y;
  float body = 0., line = 0., light = 0.;
  if (inside) { line = part(p, 0.); light = part(p, 1.); body = part(p, 2.); c = vec3(body * .05 + line * ${PLANT.toFixed(2)}); }

  // rings on the floor, and the machine lighting up
  vec3 q = FLOOR * vec3(p, 1.); vec2 ground = q.xy / q.z;
  float flash = 0., rings = 0.;
  for (int i = 0; i < ${MACHINES.length}; i++) {
    float age = machine[i].z; if (machine[i].w == 0.) continue;
    float hit = smoothstep(0., .35, age) * exp(-age * .95);
    vec2 d = (p - centre[i]) / vec2(150., 125.);
    flash += hit * exp(-dot(d, d) * 1.6);
    float r = length(ground - machine[i].xy), fine = fwidth(r) * 1.1 + .012;
    for (int k = 0; k < 3; k++) {
      float a = (age - float(k) * .42) / ${RING_TIME.toFixed(2)}; if (a <= 0. || a >= 1.) continue;
      float R = ${RING_SIZE.toFixed(2)} * (1. - pow(1. - a, 2.4));
      rings += (1. - smoothstep(fine * .6, fine * 1.8, abs(r - R))) * pow(1. - a, 1.6) * (1. - float(k) * .22);
    }
  }
  c = mix(c, vec3(light) * vec3(1., .97, .94), clamp(flash, 0., 1.) * body);
  c += ORANGE * rings * (1. - body * .82) * .95;

  // the streams, with a soft glow around them
  vec3 f = pipe(p);
  float o = min(f.x, 1.15), w = min(f.y, 1.05);
  c = mix(c, c * .25, clamp(o + w, 0., 1.));
  c += ORANGE * o + WHITE * w * (1. - min(o, 1.));
  vec2 glow = vec2(0.);
  for (int i = 0; i < 14; i++) { float a = float(i) * 2.399963, r = 5. + float(i) * 2.1; glow += pipeAt(ivec2(p + vec2(cos(a), sin(a)) * r)).xy * exp(-r * r / 420.); }
  c += (ORANGE * glow.x + WHITE * glow.y * .6) * .034;
  color = vec4(c, 1.);
}`;

export async function redline(canvas) {
  const gl = context(canvas);
  const { u } = program(gl, 'void main() { gl_Position = vec4(vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1., 0., 1.); }', FRAGMENT);
  await Promise.all([texture(gl, 0, '/img/redline-plant.webp', true), texture(gl, 1, '/img/redline-flow.png', false)]);
  gl.uniform1i(u('plant'), 0); gl.uniform1i(u('flow'), 1);
  gl.uniform2fv(u('centre'), MACHINES.flatMap((m) => [m[2], m[3]]));
  const beat = PERIOD / SPEED;
  return (t) => {
    const [w, h] = fit(gl, 1.6), wide = canvas.clientWidth > 600;
    // on a wide screen the plant keeps clear of the text on the left
    const s = Math.min(w * (wide ? .88 : .98) / PLANT_W, h * .9 / PLANT_H);
    gl.uniform2f(u('size'), w, h);
    gl.uniform4f(u('place'), wide ? w - PLANT_W * s - w * .015 : (w - PLANT_W * s) / 2, (h - PLANT_H * s) / 2, s, 0);
    gl.uniform1f(u('t'), t);
    gl.uniform4fv(u('machine'), MACHINES.flatMap((m, i) => {
      const n = t / beat - m[4] / PERIOD, round = Math.floor(n);
      // every machine answers every second time, so that the picture stays calm
      const on = (((round + i) % 2) + 2) % 2 === 0;
      return [m[0], m[1], (n - round) * beat, on ? 1 : 0];
    }));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
