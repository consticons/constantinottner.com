// Redline: the data centre cooling plant from the project page as a drawing you can turn.
// The machines are only ink on black: a few fine lines, one pixel wide. The orange flow is real 3D. The floor mirrors both.
// It turns slowly by itself. Drag turns it, the mouse wheel zooms to where the mouse is.
import { context, program, fit } from './gl.js?v=b0c79f99';

// ---- the knobs ----
const TURN = 3.2;            // degrees per second when nobody touches it
const VIEW = [-33, 27];      // first view: around, from above (degrees)
const SPEED = 3.0;           // of the orange flow, in metres per second
const STREAM = 13;           // length of one orange stream, in metres
const EVERY = 20;            // one stream every ... metres (the pipes are measured for 20)
const INK = .50;             // brightness of the lines
const PIXEL = 1.15;          // size of one ink pixel on the screen
const PAPER = .085;          // how much the surfaces themselves show
const FINE = [.078, .034];    // parts thinner than this are left out: from far away, and close up (metres)
const MIRROR = .40;          // the reflection on the floor
const THROUGH = .20;         // how much orange shines through the machines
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
layout(location = 0) in vec4 P; layout(location = 1) in vec3 N; layout(location = 2) in uvec4 K; // material, shade, spinning part, thickness
uniform vec3 low; uniform float unit, t, flip, fine; uniform mat4 view; uniform vec4 spins[7];
out vec3 p, n; out float shade, way, height; flat out float small; flat out uint kind;
void main() {
  p = low + P.xyz * unit; n = N; kind = K.x; shade = float(K.y) / 255.; way = P.w > 65534. ? -1. : P.w / 400.;
  if (K.z > 0u) { // fans and shafts turn
    vec4 s = spins[K.z]; float a = t * (s.w < 1.5 ? 1.1 : 2.6), c = cos(a), d = sin(a); vec3 q = p - s.xyz;
    if (s.w < 1.5) { q.xz = mat2(c, -d, d, c) * q.xz; n.xz = mat2(c, -d, d, c) * n.xz; } else { q.yz = mat2(c, d, -d, c) * q.yz; n.yz = mat2(c, d, -d, c) * n.yz; }
    p = q + s.xyz;
  }
  float thick = float(K.w) * .001; small = smoothstep(fine, fine * 2., thick); height = p.y;
  gl_Position = thick < fine && kind != 4u && K.z == 0u ? vec4(2., 2., 2., 1.) : view * vec4(p.x, p.y * flip, p.z, 1.);
}`;

// first step: which way every surface looks. The ink is found from this
const SURFACE = `
in vec3 p, n; in float shade, way, height; flat in float small; flat in uint kind; uniform vec3 eye; uniform float flip; out vec4 color;
void main() { vec3 m = normalize(n); if (dot(m, eye - vec3(p.x, p.y, p.z)) * flip < 0.) m = -m; color = vec4(m * .5 + .5, (flip < 0. ? exp(-height * .52) : 1.) * mix(.55, 1., small)); }`;

// second step: a line wherever a surface ends or bends sharply
const DRAW = `
uniform sampler2D look, depth, under, deep; uniform vec2 size, dots; uniform vec3 key; out vec4 color;
float far(sampler2D s, ivec2 p) { return texelFetch(s, clamp(p, ivec2(0), ivec2(dots) - 1), 0).r; }
vec3 ink(sampler2D a, sampler2D z, ivec2 p) {
  float d = far(z, p), line = 0.; vec4 m = texelFetch(a, p, 0); if (m.a < .02) return vec3(0.); vec3 n = m.xyz * 2. - 1.;
  for (int i = 0; i < 2; i++) {
    ivec2 o = i == 0 ? ivec2(1, 0) : ivec2(0, 1); float l = far(z, p - o), r = far(z, p + o);
    line = max(line, smoothstep(.0022, .0060, l + r - 2. * d)); // an edge in front of something
    vec4 b = texelFetch(a, min(p + o, ivec2(dots) - 1), 0);
    if (b.a > .02 && abs(r - d) < .004) line = max(line, .62 * smoothstep(.45, .8, 1. - dot(n, b.xyz * 2. - 1.)));
  }
  float light = .20 + .30 * (.5 + .5 * n.y) + .85 * max(dot(n, key), 0.);
  return mix(vec3(.90, .95, 1.) * light * PAPER_, vec3(.80, .89, 1.) * INK_, line) * m.a;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy / size * dots); vec3 c = ink(look, depth, p);
  if (texelFetch(look, p, 0).a < .02) c = ink(under, deep, p) * MIRROR_;
  color = vec4(c, 1.);
}`.replace('PAPER_', PAPER.toFixed(3)).replace('INK_', INK.toFixed(3)).replace('MIRROR_', MIRROR.toFixed(3));

// third step: the orange flow in the pipes
const FLOW = `
in vec3 p, n; in float shade, way, height; flat in float small; flat in uint kind; uniform vec3 eye, key; uniform float t, flip; uniform sampler2D depth, deep; uniform vec2 size, dots; out vec4 color;
void main() {
  if (way < 0.) discard;
  float d = mod(t * ${SPEED.toFixed(2)} - way, ${EVERY.toFixed(1)}), f = pow(max(0., 1. - d / ${STREAM.toFixed(1)}), 1.7) * smoothstep(0., .8, d);
  vec3 m = normalize(n), e = normalize(eye - p); float k = max(dot(m, key), 0.), rim = pow(1. - max(dot(m, e), 0.), 3.), shine = pow(max(dot(m, normalize(key + e)), 0.), 60.);
  vec3 c = vec3(1., .262, .042) * (.36 + .22 * (.5 + .5 * m.y) + .66 * k) * mix(.6, 1., shade) + vec3(1., .6, .3) * shine * .16;
  float a = clamp(f * 1.15 + rim * .10 * step(.02, f), 0., 1.) ; ivec2 q = ivec2(gl_FragCoord.xy / size * dots); float z = texelFetch(depth, q, 0).r;
  if (flip < 0.) { if (z < 1. || texelFetch(deep, q, 0).r < gl_FragCoord.z - .0035) discard; a *= ${MIRROR.toFixed(2)} * exp(-height * .52); }
  else if (z < gl_FragCoord.z - .0035) a *= ${THROUGH.toFixed(2)}; // behind a machine
  color = vec4(pow(c, vec3(1. / 2.2)) * a, a);
}`;

export async function redline(canvas) {
  const gl = context(canvas, { antialias: true, depth: true });
  const plant = await load('/scenes/plant.bin?v=90fa301c'), surface = program(gl, VERTEX, SURFACE), flow = program(gl, VERTEX, FLOW), draw = program(gl, 'void main() { gl_Position = vec4(vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1., 0., 1.); }', DRAW);
  gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const body = gl.createVertexArray(), none = gl.createVertexArray(); gl.bindVertexArray(body);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, plant.vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, plant.index, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.UNSIGNED_SHORT, false, 16, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 16, 8);
  gl.enableVertexAttribArray(2); gl.vertexAttribIPointer(2, 4, gl.UNSIGNED_BYTE, 16, 11);
  for (const q of [surface, flow]) { gl.useProgram(q.p); gl.uniform3fv(q.u('low'), plant.low); gl.uniform1f(q.u('unit'), plant.step); gl.uniform4fv(q.u('spins'), [0, 0, 0, 0, ...plant.spins.flat()]); }

  // two small pictures: the machines, and their reflection
  const sheet = () => { const o = { f: gl.createFramebuffer(), look: gl.createTexture(), depth: gl.createTexture() }; for (const x of [o.look, o.depth]) { gl.bindTexture(gl.TEXTURE_2D, x); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); } return o; };
  const near = sheet(), rear = sheet(); let small = [0, 0], turns = 0;
  const resize = (w, h) => { small = [w, h]; turns = 0; gl.activeTexture(gl.TEXTURE0); for (const o of [near, rear]) { gl.bindTexture(gl.TEXTURE_2D, o.look); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindTexture(gl.TEXTURE_2D, o.depth); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, o.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.look, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, o.depth, 0); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); };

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
    const A = [...r, -dot(r, eye)], B = [...up, -dot(up, eye)], C = [...f, -dot(f, eye)], close = 40, far = 84;
    const m = []; for (let i = 0; i < 4; i++) m.push(A[i] * sx - C[i] * ox, B[i] * sy - C[i] * oy, -C[i] * (far + close) / (far - close) - (i === 3 ? 2 * far * close / (far - close) : 0), -C[i]);
    // the light comes with the camera, so that every view looks good
    const q = a - .95, key = [Math.sin(q) * .62, .72, Math.cos(q) * .62], l = Math.hypot(...key), count = plant.index.length;
    const lw = Math.max(2, Math.round(canvas.clientWidth / PIXEL)), lh = Math.max(2, Math.round(canvas.clientHeight / PIXEL)); if (lw !== small[0] || lh !== small[1]) resize(lw, lh);

    gl.bindVertexArray(body); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.viewport(0, 0, lw, lh);
    const fine = FINE[0] * Math.pow(Math.min(1, Math.max(0, 1 / now.z)), 1) + FINE[1] * (1 - Math.min(1, 1 / now.z)), K = key.map((v) => v / l);
    gl.clearDepth(1); gl.depthFunc(gl.LEQUAL); gl.useProgram(surface.p); gl.uniformMatrix4fv(surface.u('view'), false, m); gl.uniform1f(surface.u('t'), t); gl.uniform3f(surface.u('eye'), ...eye); gl.uniform1f(surface.u('fine'), fine);
    // the reflection is so soft that every second picture is enough for it
    for (const [o, flip] of [[near, 1], ...(turns++ % 2 ? [] : [[rear, -1]])]) { gl.bindFramebuffer(gl.FRAMEBUFFER, o.f); gl.uniform1f(surface.u('flip'), flip); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0); }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(none); gl.disable(gl.DEPTH_TEST); gl.useProgram(draw.p);
    [near.look, near.depth, rear.look, rear.depth].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(draw.u(['look', 'depth', 'under', 'deep'][i]), i); });
    gl.uniform2f(draw.u('size'), w, h); gl.uniform2f(draw.u('dots'), lw, lh); gl.uniform3f(draw.u('key'), ...K); gl.drawArrays(gl.TRIANGLES, 0, 3);

    // the flow, first its reflection. It shines faintly through the machines
    gl.bindVertexArray(body); gl.enable(gl.DEPTH_TEST); gl.useProgram(flow.p); gl.uniformMatrix4fv(flow.u('view'), false, m); gl.uniform1f(flow.u('t'), t); gl.uniform1f(flow.u('fine'), 0); gl.uniform3f(flow.u('eye'), ...eye); gl.uniform3f(flow.u('key'), ...K);
    gl.uniform1i(flow.u('depth'), 1); gl.uniform1i(flow.u('deep'), 3); gl.uniform2f(flow.u('size'), w, h); gl.uniform2f(flow.u('dots'), lw, lh);
    const pipes = plant.pipes, from = (count - pipes) * 4;
    for (const flip of [-1, 1]) {
      gl.uniform1f(flow.u('flip'), flip); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND);
      gl.colorMask(false, false, false, false); gl.drawElements(gl.TRIANGLES, pipes, gl.UNSIGNED_INT, from); gl.colorMask(true, true, true, true);
      gl.enable(gl.BLEND); gl.drawElements(gl.TRIANGLES, pipes, gl.UNSIGNED_INT, from);
    }
  };
}
