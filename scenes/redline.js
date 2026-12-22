// Redline: the data centre cooling plant from the project page as a real 3D model.
// It turns slowly by itself. Drag turns it, the mouse wheel zooms to where the mouse is.
import { context, program, fit } from './gl.js';

// ---- the knobs ----
const TURN = 3.2;            // degrees per second when nobody touches it
const VIEW = [-33, 27];      // first view: around, from above (degrees)
const SPEED = 3.0;           // of the orange flow, in metres per second
const STREAM = 13;           // length of one orange stream, in metres
const EVERY = 20;            // one stream every ... metres (the pipes are measured for 20)
const REST = .035;           // how orange the pipes are between two streams
const LIGHT = .40;           // brightness of the machines
const MIRROR = .16;          // reflection on the floor
const ZOOM = [.8, 6];        // furthest and closest

async function load(url) {
  const file = await fetch(url), raw = await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const size = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size)));
  // the file is stored column by column, because that packs smaller
  const back = (from, rows, bytes) => { const a = new Uint8Array(raw, from, rows * bytes), b = new Uint8Array(rows * bytes); for (let c = 0; c < bytes; c++) for (let r = 0, k = c * rows; r < rows; r++) b[r * bytes + c] = a[k + r]; return b; };
  const vertices = back(4 + size, head.vertices, 16), index = new Uint32Array(back(4 + size + head.vertices * 16, head.index, 4).buffer);
  for (let i = 0, v = 0; i < index.length; i++) { v += (index[i] >>> 1) ^ -(index[i] & 1); index[i] = v; }
  return { ...head, vertices, index };
}

const VERTEX = `
layout(location = 0) in vec4 P; layout(location = 1) in vec3 N; layout(location = 2) in uvec3 K; // material, shade, spinning part
uniform vec3 low; uniform float unit, flip, t; uniform mat4 view; uniform vec4 spins[7];
out vec3 p, n; out float shade, way; flat out uint kind;
void main() {
  p = low + P.xyz * unit; n = N; kind = K.x; shade = float(K.y) / 255.; way = P.w > 65534. ? -1. : P.w / 400.;
  if (K.z > 0u) { // fans and shafts turn
    vec4 s = spins[K.z]; float a = t * (s.w < 1.5 ? 1.1 : 2.6), c = cos(a), d = sin(a); vec3 q = p - s.xyz;
    if (s.w < 1.5) { q.xz = mat2(c, -d, d, c) * q.xz; n.xz = mat2(c, -d, d, c) * n.xz; } else { q.yz = mat2(c, d, -d, c) * q.yz; n.yz = mat2(c, d, -d, c) * n.yz; }
    p = q + s.xyz;
  }
  gl_Position = view * vec4(p.x, p.y * flip, p.z, 1.);
}`;

const FRAGMENT = `
in vec3 p, n; in float shade, way; flat in uint kind;
uniform vec3 eye, key; uniform float t, flip, light;
out vec4 color;
void main() {
  vec3 m = normalize(n), e = normalize(eye - p), h = normalize(key + e);
  if (flip > 0. && dot(m, e) < 0.) m = -m;
  float base = kind == 0u ? .30 : kind == 1u ? .13 : kind == 2u ? .16 : kind == 3u ? .07 : kind == 4u ? .09 : kind == 5u ? .2 : .1;
  float k = max(dot(m, key), 0.), sky = .5 + .5 * m.y, edge = pow(1. - max(dot(m, e), 0.), 4.);
  float side = max(dot(m, normalize(vec3(-key.z, .25, key.x))), 0.);
  float ao = mix(.22, 1., shade * shade);
  float lit = base * (.05 + .20 * sky + 1.15 * k + .16 * side) * ao;
  float shine = pow(max(dot(m, h), 0.), kind == 4u || kind == 5u ? 70. : 30.) * .30 * ao + edge * .16 * ao;
  vec3 c = vec3(.97, .985, 1.) * (lit + shine) * light;
  if (way >= 0.) { // the flow: a soft front, then a long tail
    float d = mod(t * ${SPEED.toFixed(2)} - way, ${EVERY.toFixed(1)});
    float f = pow(max(0., 1. - d / ${STREAM.toFixed(1)}), 1.9) * smoothstep(0., .8, d);
    float o = mix(${REST.toFixed(3)}, 1., f);
    vec3 orange = vec3(1., .262, .042) * (.30 + .22 * sky + .72 * k + .12 * side) * mix(.45, 1., ao);
    c = mix(c, orange * 1.05 + vec3(1., .6, .3) * shine * .5, o);
  }
  if (flip < 0.) c *= ${MIRROR.toFixed(3)} * exp(-p.y * .75);
  color = vec4(pow(c, vec3(1. / 2.2)), 1.);
}`;

export async function redline(canvas) {
  const gl = context(canvas, { antialias: true, depth: true });
  const plant = await load('/scenes/plant.bin'), { u } = program(gl, VERTEX, FRAGMENT);
  gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 1);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, plant.vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, plant.index, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.UNSIGNED_SHORT, false, 16, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 16, 8);
  gl.enableVertexAttribArray(2); gl.vertexAttribIPointer(2, 3, gl.UNSIGNED_BYTE, 16, 11);
  gl.uniform3fv(u('low'), plant.low); gl.uniform1f(u('unit'), plant.step); gl.uniform1f(u('light'), LIGHT);
  gl.uniform4fv(u('spins'), [0, 0, 0, 0, ...plant.spins.flat()]);

  const RAD = Math.PI / 180, FAR = 62, CENTRE = [.4, 1.5, 0], clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // where the camera is, where it is going, and how fast it turns by itself
  let now, to, idle, last = 0, was = Infinity;
  const reset = () => { now = { a: VIEW[0], b: VIEW[1], z: 1, x: 0, y: 0 }; to = { ...now }; idle = 1; };
  reset();

  return (t, since = 0, mouse = null, hand = null) => {
    const [w, h] = fit(gl, 2), dt = clamp(t - last, 0, .05), wide = canvas.clientWidth > 600; last = t;
    if (since < was) reset(); was = since; // opened again: back to the first view

    if (hand?.down) idle = 0; else idle = Math.min(1, idle + dt / 2.5);
    to.a += TURN * idle * idle * dt;
    if (hand) {
      to.a -= hand.dx * .32; to.b = clamp(to.b + hand.dy * .25, 4, 86);
      if (hand.wheel) { // zoom to the spot under the mouse
        const z = clamp(to.z * Math.exp(-hand.wheel * .0014), ...ZOOM), f = z / to.z, mx = mouse ? mouse.x / canvas.clientWidth * 2 - 1 : 0, my = mouse ? 1 - mouse.y / canvas.clientHeight * 2 : 0;
        const room = Math.max(0, z - 1) * .75;
        to.x = clamp(mx + (to.x - mx) * f, -room, room); to.y = clamp(my + (to.y - my) * f, -room * .7, room * .7); to.z = z;
      }
    }
    const e = dt ? 1 - Math.exp(-dt * 9) : 1; for (const k in now) now[k] += (to[k] - now[k]) * e;

    const a = now.a * RAD, b = now.b * RAD, f = [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)], r = [Math.cos(a), 0, -Math.sin(a)];
    const up = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]], eye = CENTRE.map((c, i) => c + f[i] * FAR);
    const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], sx = (wide ? 3.55 : 3.8) * now.z, sy = sx * w / h, ox = (wide ? .05 : 0) + now.x, oy = now.y + .02;
    const A = [...r, -dot(r, eye)], B = [...up, -dot(up, eye)], C = [...f, -dot(f, eye)], near = 30, far = 100;
    const m = []; for (let i = 0; i < 4; i++) m.push(A[i] * sx - C[i] * ox, B[i] * sy - C[i] * oy, -C[i] * (far + near) / (far - near) - (i === 3 ? 2 * far * near / (far - near) : 0), -C[i]);
    gl.uniformMatrix4fv(u('view'), false, m); gl.uniform1f(u('t'), t);
    // the light comes with the camera, so that every view looks good
    const q = a - .95; const key = [Math.sin(q) * .62, .72, Math.cos(q) * .62], l = Math.hypot(...key);
    gl.uniform3f(u('key'), ...key.map((v) => v / l));

    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const flip of [-1, 1]) {
      gl.uniform1f(u('flip'), flip); gl.uniform3f(u('eye'), eye[0], eye[1] * flip, eye[2]);
      gl.drawElements(gl.TRIANGLES, plant.index.length, gl.UNSIGNED_INT, 0);
      if (flip < 0) gl.clear(gl.DEPTH_BUFFER_BIT);
    }
  };
}
