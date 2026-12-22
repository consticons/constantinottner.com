// Wind tunnel: air around a Formula car. It also flows under the floor and under the rear wing.
// A ball hangs in the air, the mouse moves it, and the lines bend around it.
// The flow is solved beforehand (air-formel.bin). The ball is added with the circle theorem.
import { context, program, fit } from './gl.js';
import { paintCar } from './cars.js';

// ---- the knobs ----
const UNDER = 2, WING = 2;  // lines under the car, and between the car and its rear wing
const ABOVE = [.13, .17];   // distance of the lines over the car: close to it, and high up (metres)
const WIND = 1.5;           // metres per second on the screen
const STREAK = 3.4;         // one light every ... metres
const REST = .27;           // brightness of the lines between two lights
const BALL = .46;           // size of the ball in metres
const FAST = [1.2, 1.75];   // from which speed the air turns orange (1 is the wind), and when it is fully orange

const FLOOR = .2, REAR = .72; // how much air passes under the car, and under the car and the wing together
const LEVELS = [...Array.from({ length: UNDER }, (_, i) => FLOOR * (i + 1) / (UNDER + 1)), ...Array.from({ length: WING }, (_, i) => FLOOR + (REAR - FLOOR) * (i + 1.08) / (WING + .9))];
for (let y = REAR + .045; LEVELS.length < 36; y += ABOVE[0] + (ABOVE[1] - ABOVE[0]) * Math.min(1, (y - REAR) / 2)) LEVELS.push(y);
const top = (x) => .16 + 1.0 * Math.max(0, 1 - ((x - .35) / 3.6) ** 2) ** .8; // the ball glides over this

const FRAGMENT = `
uniform sampler2D air, car; uniform vec4 view, ball, place; uniform vec2 size; uniform float t, thin, levels[36];
out vec4 color;
const vec3 ORANGE = vec3(1., .565, .25);
vec2 field(vec2 p) { // amount of air below this point, and how long it has been on its way. Smoothed over 16 points
  const vec2 n = vec2(640., 320.); vec2 q = vec2((p.x + 6.4) / 12.8, max(p.y, .01) / 5.6) * n - .5, f = fract(q); q -= f;
  vec2 a = 1. - f, w0 = a * a * a / 6., w3 = f * f * f / 6., w1 = 2. / 3. - .5 * f * f * (2. - f), w2 = 1. - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (q - .5 + w1 / g0) / n, h1 = (q + 1.5 + w3 / g1) / n;
  vec2 v = g0.y * (g0.x * texture(air, h0).rg + g1.x * texture(air, vec2(h1.x, h0.y)).rg) + g1.y * (g0.x * texture(air, vec2(h0.x, h1.y)).rg + g1.x * texture(air, h1).rg);
  return vec2(v.x + p.y, clamp(v.y, -4., 9.) + p.x);
}
vec2 flow(vec2 p) {
  vec2 a = field(p), d = p - ball.xy, m = ball.xy + d * ball.z * ball.z / max(dot(d, d), ball.z * ball.z * .6);
  float still = 1. - exp(-max(a.x - ${REAR.toFixed(2)}, 0.) / .22); // at the car itself the air keeps to its surface
  return a + vec2((field(ball.xy).x - field(m).x) * mix(1., still, smoothstep(4.6, 3.2, abs(p.x))), 0.);
}
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  vec2 uv = gl_FragCoord.xy / size, p = view.xy + uv * view.zw; float px = view.z / size.x; vec3 c = vec3(0.);
  vec2 f = flow(p); float v = length(vec2(dFdx(f.x), dFdy(f.x))) / px; // the closer the lines, the faster the air
  if (p.y > 0.) {
    float far = 1e3, id = 0.; for (int i = 0; i < 36; i++) { float d = abs(f.x - levels[i]); if (d < far) { far = d; id = float(i); } }
    float line = 1. - smoothstep(thin * .5 - .5, thin * .5 + .6, far / max(v * px, 1e-5));
    float run = fract((f.y - t * ${WIND.toFixed(2)}) / ${STREAK.toFixed(2)} + hash(id)), glow = pow(run, 3.) * smoothstep(1., .97, run), hot = smoothstep(${FAST[0].toFixed(2)}, ${FAST[1].toFixed(2)}, v);
    c = mix(vec3(.80, .83, .88), ORANGE, hot) * line * (${REST.toFixed(2)} + .75 * glow + .6 * hot) * mix(.35, 1., smoothstep(0., .7, v));
  } else { // the road runs past underneath
    c = vec3(.55) * (1. - smoothstep(0., px * 1.2, abs(p.y + px) - thin * px * .5));
    c += vec3(.32) * (1. - smoothstep(thin * px * .7, thin * px * .7 + px, abs(p.y + .09))) * step(fract((p.x - t * ${WIND.toFixed(2)}) / .97), .42);
  }
  float r = length(p - ball.xy) - ball.z; vec2 n = (p - ball.xy) / ball.z;
  c = mix(c, vec3(.035 + .10 * smoothstep(1.1, 0., length(n - vec2(-.35, .5)))), 1. - smoothstep(-px, px, r));
  c += vec3(.92) * (1. - smoothstep(thin * px * .5, thin * px * .5 + px, abs(r + px)));
  vec2 at = (p - place.xy) / place.zw; vec4 k = texture(car, vec2(at.x, 1. - at.y)); if (at.x < 0. || at.y < 0. || at.x > 1. || at.y > 1.) k = vec4(0.); color = vec4(c * (1. - k.a) + k.rgb, 1.);
}`;

export async function loadAir(url) { // the file is stored column by column, because that packs smaller
  const rows = 640 * 320, file = await fetch(url), raw = new Uint8Array(await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), out = new Uint8Array(rows * 4);
  for (let c = 0; c < 4; c++) for (let r = 0; r < rows; r++) out[r * 4 + c] = raw[c * rows + r];
  return new Uint16Array(out.buffer);
}

export async function windtunnel(canvas) {
  const gl = context(canvas), air = await loadAir('/scenes/air-formel.bin'), { u } = program(gl, 'void main() { gl_Position = vec4(vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1., 0., 1.); }', FRAGMENT);
  for (const [i, name] of ['air', 'car'].entries()) {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.uniform1i(u(name), i);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    if (!i) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, 640, 320, 0, gl.RG, gl.HALF_FLOAT, air);
  }
  gl.uniform1fv(u('levels'), LEVELS); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const sheet = document.createElement('canvas'), pen = sheet.getContext('2d'), ball = { x: .8, y: 2.9, grip: 0, clock: 0 }; let last = 0;

  return (t, since, mouse) => {
    const [W, H] = fit(gl, 2), dt = Math.min(.05, Math.max(0, t - last)), wide = canvas.clientWidth > 600; last = t;
    const w = wide ? 9.7 : 7.6, h = w * H / W, view = [wide ? -5.5 : -3.9, -h * (wide ? .17 : .1), w, h], dpr = W / canvas.clientWidth, thin = Math.max(1.25, dpr * 1.25), s = W / w;

    // the ball follows the mouse, or drifts on from where it was, and never touches the car
    let to; if (mouse) { to = [view[0] + mouse.x / canvas.clientWidth * w, view[1] + (1 - mouse.y / canvas.clientHeight) * h]; ball.grip = 1; }
    else { if (ball.grip > .5) ball.clock = 0; ball.grip = Math.max(0, ball.grip - dt * .8); ball.clock += dt; to = [.9 + 2.4 * Math.sin(ball.clock * .23), 2.7 + .8 * Math.sin(ball.clock * .37 + .6)]; }
    to[1] = Math.max(to[1], top(to[0]) + BALL);
    const e = dt ? 1 - Math.exp(-dt * (mouse ? 11 : .9)) : mouse ? 1 : 0; ball.x += (to[0] - ball.x) * e; ball.y += (to[1] - ball.y) * e;

    // the car, on a sheet that is just big enough for it
    const cw = Math.ceil(5.9 * s), ch = Math.ceil(1.15 * s), place = [Math.round((-3.15 - view[0]) * s) / s + view[0], Math.round((-.05 - view[1]) * s) / s + view[1], cw / s, ch / s];
    if (sheet.width !== cw || sheet.height !== ch) { sheet.width = cw; sheet.height = ch; } else pen.clearRect(0, 0, cw, ch);
    paintCar(pen, 'formel', (x) => (x - place[0]) * s, (y) => ch - (y - place[1]) * s, s, thin, t * WIND);
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    gl.uniform4f(u('view'), ...view); gl.uniform4f(u('place'), ...place); gl.uniform4f(u('ball'), ball.x, ball.y, BALL, 1); gl.uniform2f(u('size'), W, H); gl.uniform1f(u('t'), t); gl.uniform1f(u('thin'), thin);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
