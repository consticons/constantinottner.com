// Wind tunnel: air around a Formula car. It also flows under the floor and under the rear wing.
// The lines hang in the wind like strings. The mouse pulls them along and parts them, the wind carries the waves away.
// The flow is solved beforehand (air-formel.bin). The waves are worked out here, on a small grid.
import { context, program, fit } from './gl.js';
import { paintCar } from './cars.js';

// ---- the knobs ----
const UNDER = 2, WING = 2;  // lines under the car, and between the car and its rear wing
const ABOVE = [.13, .17];   // distance of the lines over the car: close to it, and high up (metres)
const WIND = 1.5;           // metres per second on the screen
const STREAK = 4.2;         // one light every ... metres
const REST = .25;           // brightness of the lines between two lights
const HAND = .62;           // size of the hand in the wind, in metres
const PULL = .50;           // how far a line can be pulled, in metres
const SWING = .62;          // how often a string swings, per second
const CALM = 1.25;          // how soon it comes to rest again
const BREEZE = 6.5;         // without the mouse, a soft gust passes every ... seconds
const FAST = [1.2, 1.75];   // from which speed the air turns orange (1 is the wind), and when it is fully orange

const FLOOR = .2, REAR = .72; // how much air passes under the car, and under the car and the wing together
const LEVELS = [...Array.from({ length: UNDER }, (_, i) => FLOOR * (i + 1) / (UNDER + 1)), ...Array.from({ length: WING }, (_, i) => FLOOR + (REAR - FLOOR) * (i + 1.08) / (WING + .9))];
for (let y = REAR + .045; LEVELS.length < 36; y += ABOVE[0] + (ABOVE[1] - ABOVE[0]) * Math.min(1, (y - REAR) / 2)) LEVELS.push(y);
const NX = 128, NY = 80; // the grid of the waves

const FRAGMENT = `
uniform sampler2D air, car, waves; uniform vec4 view, place; uniform vec2 size; uniform float t, thin, levels[36];
out vec4 color;
const vec3 ORANGE = vec3(1., .565, .25);
vec4 soft(sampler2D s, vec2 q, vec2 n) { // reads a picture smoothly over 16 points
  q = q * n - .5; vec2 f = fract(q); q -= f;
  vec2 a = 1. - f, w0 = a * a * a / 6., w3 = f * f * f / 6., w1 = 2. / 3. - .5 * f * f * (2. - f), w2 = 1. - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (q - .5 + w1 / g0) / n, h1 = (q + 1.5 + w3 / g1) / n;
  return g0.y * (g0.x * texture(s, h0) + g1.x * texture(s, vec2(h1.x, h0.y))) + g1.y * (g0.x * texture(s, vec2(h0.x, h1.y)) + g1.x * texture(s, h1));
}
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  vec2 uv = gl_FragCoord.xy / size, p = view.xy + uv * view.zw; float px = view.z / size.x; vec3 c = vec3(0.);
  vec2 f = soft(air, vec2((p.x + 6.4) / 12.8, max(p.y, .01) / 5.6), vec2(640., 320.)).rg; f = vec2(f.x + p.y, clamp(f.y, -4., 9.) + p.x);
  // close to the car the air keeps to its surface, further out it swings
  float wave = soft(waves, uv, vec2(${NX}., ${NY}.)).r * (1. - exp(-pow(max(f.x - .72, 0.) / .80, 1.6))); f.x += wave;
  float v = length(vec2(dFdx(f.x), dFdy(f.x))) / px; // the closer the lines, the faster the air
  if (p.y > 0.) {
    float far = 1e3, id = 0.; for (int i = 0; i < 36; i++) { float d = abs(f.x - levels[i]); if (d < far) { far = d; id = float(i); } }
    float line = 1. - smoothstep(thin * .5 - .5, thin * .5 + .6, far / max(v * px, 1e-5));
    float run = fract((f.y - t * ${WIND.toFixed(2)}) / ${STREAK.toFixed(2)} + hash(id)), glow = pow(run, 3.) * smoothstep(1., .965, run), hot = smoothstep(${FAST[0].toFixed(2)}, ${FAST[1].toFixed(2)}, v);
    c = mix(vec3(.80, .83, .88), ORANGE, hot) * line * (${REST.toFixed(2)} + .72 * glow + .6 * hot + .5 * smoothstep(.02, .4, abs(wave))) * mix(.35, 1., smoothstep(0., .7, v));
  } else { // the road runs past underneath
    c = vec3(.55) * (1. - smoothstep(0., px * 1.2, abs(p.y + px) - thin * px * .5));
    c += vec3(.32) * (1. - smoothstep(thin * px * .7, thin * px * .7 + px, abs(p.y + .09))) * step(fract((p.x - t * ${WIND.toFixed(2)}) / .97), .42);
  }
  vec2 at = (p - place.xy) / place.zw; vec4 k = texture(car, vec2(at.x, 1. - at.y)); if (at.x < 0. || at.y < 0. || at.x > 1. || at.y > 1.) k = vec4(0.); color = vec4(c * (1. - k.a) + k.rgb, 1.);
}`;

export async function loadAir(url) { // the file is stored column by column, because that packs smaller
  const rows = 640 * 320, file = await fetch(url), raw = new Uint8Array(await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), out = new Uint8Array(rows * 4);
  for (let c = 0; c < 4; c++) for (let r = 0; r < rows; r++) out[r * 4 + c] = raw[c * rows + r];
  return new Uint16Array(out.buffer);
}

export async function windtunnel(canvas) {
  const gl = context(canvas), air = await loadAir('/scenes/air-formel.bin'), { u } = program(gl, 'void main() { gl_Position = vec4(vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1., 0., 1.); }', FRAGMENT);
  for (const [i, name] of ['air', 'car', 'waves'].entries()) {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.uniform1i(u(name), i);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    if (!i) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, 640, 320, 0, gl.RG, gl.HALF_FLOAT, air);
  }
  gl.uniform1fv(u('levels'), LEVELS); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const sheet = document.createElement('canvas'), pen = sheet.getContext('2d');
  const pull = new Float32Array(NX * NY), speed = new Float32Array(NX * NY), pull0 = new Float32Array(NX * NY), speed0 = new Float32Array(NX * NY), shown = new Float32Array(NX * NY);
  const hand = { x: 0, y: 0, vx: 0, vy: 0, on: false }; let last = 0, idle = BREEZE - 2.5;

  // one short step of the strings: the wind carries them, they swing, and the hand drags them along
  function swing(dt, w, h) {
    pull0.set(pull); speed0.set(speed); const cx = w / NX, cy = h / NY, back = WIND * dt / cx, k = (2 * Math.PI * SWING) ** 2, along = (1.9 / cx) ** 2, across = (.9 / cy) ** 2, still = Math.exp(-dt * CALM), grip = hand.on ? 1 - Math.exp(-dt * 13) : 0;
    const vy = Math.max(-4, Math.min(4, hand.vy)), vx = Math.min(4, Math.abs(hand.vx)) * .5;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const n = j * NX + i, l = i ? n - 1 : -1, d = l < 0 ? pull0[n] * (1 - back) : pull0[n] + (pull0[l] - pull0[n]) * back; let q = l < 0 ? speed0[n] * (1 - back) : speed0[n] + (speed0[l] - speed0[n]) * back;
      const e = i < NX - 1 ? pull0[n + 1] : pull0[n], a = l < 0 ? 0 : pull0[l], u = j < NY - 1 ? pull0[n + NX] : pull0[n], o = j ? pull0[n - NX] : pull0[n];
      q = (q + dt * (along * (e + a - 2 * pull0[n]) + across * (u + o - 2 * pull0[n]) - k * d)) * still;
      if (grip) { const x = ((i + .5) * cx - hand.x) / HAND, y = ((j + .5) * cy - hand.y) / HAND, near = Math.exp(-(x * x + y * y) * .5); if (near > .004) q += (-vy - vx * y * 1.3 - q) * near * grip; }
      speed[n] = q; pull[n] = d + q * dt;
    }
  }

  return (t, since, mouse) => {
    const [W, H] = fit(gl, 2), dt = Math.min(.05, Math.max(0, t - last)), wide = canvas.clientWidth > 600; last = t;
    const w = wide ? 9.7 : 7.6, h = w * H / W, view = [wide ? -5.5 : -3.9, -h * (wide ? .17 : .1), w, h], dpr = W / canvas.clientWidth, thin = Math.max(1.25, dpr * 1.25), s = W / w;

    // the hand: the mouse, or now and then a soft gust that passes by itself
    let to = null; if (mouse) { to = [mouse.x / canvas.clientWidth * w, (1 - mouse.y / canvas.clientHeight) * h]; idle = 0; }
    else { idle += dt; const f = (idle % BREEZE) / 1.7; if (f < 1) to = [w * (.30 + .30 * f), h * (.60 + .10 * Math.sin(Math.floor(idle / BREEZE) * 2.4)) + .55 * Math.sin(f * 6.283)]; }
    if (to && dt) { const e = 1 - Math.exp(-dt * 22), x = hand.on ? hand.x + (to[0] - hand.x) * e : to[0], y = hand.on ? hand.y + (to[1] - hand.y) * e : to[1]; hand.vx = hand.on ? (x - hand.x) / dt : 0; hand.vy = hand.on ? (y - hand.y) / dt : 0; hand.x = x; hand.y = y; hand.on = true; } else hand.on = false;
    const steps = Math.ceil(dt / .009); for (let i = 0; i < steps; i++) swing(dt / steps, w, h);
    // however hard someone shakes, no line may overtake the next one: that would tear it into a loop
    const least = .55 * h / NY; for (let i = 0; i < shown.length; i++) shown[i] = PULL * Math.tanh(pull[i] / PULL);
    for (let i = 0; i < NX; i++) { let a = shown[i], b = shown[(NY - 1) * NX + i]; for (let j = 0; j < NY; j++) pull0[j * NX + i] = a = Math.max(shown[j * NX + i], a - least); for (let j = NY - 1; j >= 0; j--) { const n = j * NX + i; b = Math.min(shown[n], b + least); shown[n] = (pull0[n] + b) / 2; } }
    gl.activeTexture(gl.TEXTURE2); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, NX, NY, 0, gl.RED, gl.FLOAT, shown); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

    // the car, on a sheet that is just big enough for it
    const cw = Math.ceil(5.9 * s), ch = Math.ceil(1.15 * s), place = [Math.round((-3.15 - view[0]) * s) / s + view[0], Math.round((-.05 - view[1]) * s) / s + view[1], cw / s, ch / s];
    if (sheet.width !== cw || sheet.height !== ch) { sheet.width = cw; sheet.height = ch; } else pen.clearRect(0, 0, cw, ch);
    paintCar(pen, 'formel', (x) => (x - place[0]) * s, (y) => ch - (y - place[1]) * s, s, thin, t * WIND);
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    gl.uniform4f(u('view'), ...view); gl.uniform4f(u('place'), ...place); gl.uniform2f(u('size'), W, H); gl.uniform1f(u('t'), t); gl.uniform1f(u('thin'), thin);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
