// Wind tunnel: air around a Formula car. It also flows under the floor and under the rear wing.
// The mouse holds a round body that nobody sees. You only see what the air does around it, right up to the car.
// The flow around the car is solved beforehand (air-formel.bin). The answer to the moving body is solved here, for every picture:
// the air goes around the body, around the car and along the road at the same time.
import { context, program, fit } from './gl.js';
import { paintCar, CARS } from './cars.js';

// ---- the knobs ----
const UNDER = 2, WING = 4;  // lines under the car, and between the car and its rear wing
const ABOVE = [.095, .21];  // distance of the lines over the car: close to it, and high up (metres)
const WIND = 1.5;           // metres per second on the screen
const STREAK = 4.2;         // one light every ... metres
const REST = .27;           // brightness of the lines between two lights
const BODY = .36;           // size of the body in the mouse, in metres
const SPACE = .05;          // how close it may come to the car
const FAST = [1.2, 1.75];   // from which speed the air turns orange (1 is the wind), and when it is fully orange

const FLOOR = .2, REAR = .72; // how much air passes under the car, and under the car and the wing together
const LEVELS = [...Array.from({ length: UNDER }, (_, i) => FLOOR * (i + 1) / (UNDER + 1)), ...Array.from({ length: WING }, (_, i) => FLOOR + (REAR - FLOOR) * (i + .72) / (WING + .1))];
for (let y = REAR + .045; LEVELS.length < 38; y += ABOVE[0] + (ABOVE[1] - ABOVE[0]) * Math.min(1, (y - REAR) / 2.4)) LEVELS.push(y);

// the outline of the car in short pieces: x, height, length
const PIECES = [-.921,.121,.142,-1.057,.159,.142,-1.196,.187,.142,-1.335,.194,.138,-1.462,.166,.126,-1.59,.14,.142,-1.732,.14,.142,-1.874,.14,.142,-2,.171,.128,-2.127,.202,.142,-2.269,.201,.142,-2.41,.194,.14,-2.546,.165,.142,-2.684,.134,.142,-2.825,.126,.142,-2.93,.153,.089,-2.895,.184,.14,-2.755,.19,.142,-2.647,.219,.09,-2.586,.284,.092,-2.519,.334,.088,-2.433,.351,.088,-2.347,.367,.088,-2.26,.382,.088,-2.173,.397,.088,-2.099,.428,.077,-2.053,.491,.088,-2.011,.568,.088,-1.952,.632,.088,-1.879,.68,.088,-1.797,.709,.088,-1.711,.717,.088,-1.625,.704,.088,-1.544,.671,.088,-1.474,.619,.088,-1.415,.556,.086,-1.344,.527,.088,-1.257,.538,.088,-1.17,.548,.088,-1.083,.557,.088,-.995,.566,.088,-.908,.575,.088,-.82,.584,.088,-.733,.593,.088,-.645,.601,.088,-.558,.609,.088,-.47,.616,.088,-.388,.597,.087,-.308,.567,.087,-.222,.565,.088,-.143,.594,.085,-.095,.66,.087,-.07,.744,.088,-.023,.811,.086,.055,.843,.087,.133,.824,.086,.199,.816,.072,.248,.874,.088,.303,.936,.086,.384,.958,.087,.47,.946,.088,.553,.919,.088,.637,.892,.088,.72,.864,.088,.803,.834,.088,.886,.804,.088,.968,.773,.088,1.049,.74,.088,1.13,.706,.088,1.211,.671,.088,1.292,.638,.088,1.374,.604,.088,1.455,.572,.088,1.537,.557,.081,1.618,.573,.087,1.702,.592,.088,1.789,.584,.087,1.868,.551,.087,1.934,.495,.088,2.002,.448,.083,2.085,.428,.088,2.144,.389,.073,2.117,.343,.088,2.041,.305,.084,1.983,.214,.14,1.89,.141,.137,1.752,.133,.142,1.61,.133,.142,1.475,.146,.13,1.342,.146,.142,1.203,.121,.142,1.062,.11,.142,.92,.109,.142,.778,.107,.142,.637,.107,.142,.495,.107,.142,.353,.106,.142,.211,.105,.142,.069,.105,.142,-.073,.104,.142,-.214,.103,.142,-.356,.103,.142,-.498,.103,.142,-.64,.101,.142,-.782,.101,.142,1.974,.765,.07,1.963,.799,.065,2.024,.823,.076,2.099,.824,.075,2.173,.835,.075,2.244,.861,.075,2.309,.898,.076,2.372,.94,.076,2.434,.983,.075,2.471,.977,.056,2.448,.925,.076,2.389,.877,.076,2.329,.832,.076,2.265,.793,.075,2.195,.766,.075,2.121,.754,.075,2.045,.753,.076], N = PIECES.length / 3;

const AIR = `
uniform sampler2D air; uniform vec4 body; // x, height, size
vec4 soft(sampler2D s, vec2 q, vec2 n) { // reads a picture smoothly over 16 points
  q = q * n - .5; vec2 f = fract(q); q -= f;
  vec2 a = 1. - f, w0 = a * a * a / 6., w3 = f * f * f / 6., w1 = 2. / 3. - .5 * f * f * (2. - f), w2 = 1. - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (q - .5 + w1 / g0) / n, h1 = (q + 1.5 + w3 / g1) / n;
  return g0.y * (g0.x * texture(s, h0) + g1.x * texture(s, vec2(h1.x, h0.y))) + g1.y * (g0.x * texture(s, vec2(h0.x, h1.y)) + g1.x * texture(s, h1));
}
vec2 wind(vec2 p) { vec2 f = soft(air, vec2((p.x + 6.4) / 12.8, max(p.y, .01) / 5.6), vec2(640., 320.)).rg; return vec2(f.x + p.y, clamp(f.y, -4., 9.) + p.x); }
vec2 inside(vec2 p) { vec2 d = p - body.xy; return body.xy + d * body.z * body.z / max(dot(d, d), body.z * body.z * .5); } // the mirror point in the round body
`;
// first step, small: what the car and the road answer to the body
const ANSWER = `${AIR}
uniform vec4 piece[${N}]; uniform vec4 frame; out vec4 color; in vec2 at;
float car(vec2 p) { float s = 0.; for (int i = 0; i < ${N}; i++) { vec2 a = p - piece[i].xy, b = vec2(a.x, p.y + piece[i].y); s += piece[i].w * log((dot(a, a) + 4e-4) / (dot(b, b) + 4e-4)); } return s; }
void main() { vec2 p = frame.xy + at * frame.zw, m = inside(vec2(p.x, -p.y)); color = vec4(car(p) + wind(m).x + car(m) - wind(body.xy).x - car(body.xy), 0., 0., 1.); }`;
// second step: the lines
const FRAGMENT = `${AIR}
uniform sampler2D car, answer; uniform vec4 view, place, frame; uniform vec2 size; uniform float t, thin, levels[38];
out vec4 color;
const vec3 ORANGE = vec3(1., .565, .25);
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float full(vec2 p) { return wind(p).x + soft(answer, (p - frame.xy) / frame.zw, vec2(GX, GY)).r; }
float edge(vec2 a, float x) { float q = clamp((x - a.x) / (5.2 - a.x), 0., 1.); return mix(a.y, ${FLOOR.toFixed(2)}, .75 * q * q * (3. - 2. * q) + .25 * q); }
void main() {
  vec2 uv = gl_FragCoord.xy / size, p = view.xy + uv * view.zw; float px = view.z / size.x; vec3 c = vec3(0.);
  float f = full(p) - full(inside(p)) + full(body.xy), way = wind(p).y;
  float rough = fwidth(way) / px, v = length(vec2(dFdx(f), dFdy(f))) / px; // the closer the lines, the faster the air
  if (p.y > 0.) {
    float far = 1e3, id = 0.; for (int i = 0; i < 38; i++) { float d = abs(f - levels[i]); if (d < far) { far = d; id = float(i); } }
    float line = 1. - smoothstep(thin * .5 - .5, thin * .5 + .6, far / max(v * px, 1e-5));
    float run = fract((way - t * ${WIND.toFixed(2)}) / ${STREAK.toFixed(2)} + hash(id)), glow = pow(run, 3.) * smoothstep(1., .965, run) * smoothstep(6., 3., rough), hot = smoothstep(${FAST[0].toFixed(2)}, ${FAST[1].toFixed(2)}, v);
    c = mix(vec3(.80, .83, .88), ORANGE, hot) * line * (${REST.toFixed(2)} + .72 * glow + .6 * hot) * mix(.35, 1., smoothstep(0., .7, v)) * smoothstep(0., 2. * px, length(p - body.xy) - body.z)
      * (p.x > 1.9 ? 1. - smoothstep(.01, .035, min(edge(vec2(1.95, .55), p.x) - p.y, p.y - edge(vec2(1.2, .125), p.x))) : 1.); // still air behind the car
  } else { // the road runs past underneath
    c = vec3(.55) * (1. - smoothstep(0., px * 1.2, abs(p.y + px) - thin * px * .5));
    c += vec3(.32) * (1. - smoothstep(thin * px * .7, thin * px * .7 + px, abs(p.y + .09))) * step(fract((p.x - t * ${WIND.toFixed(2)}) / .97), .42);
  }
  vec2 at = (p - place.xy) / place.zw; vec4 k = texture(car, vec2(at.x, 1. - at.y)); if (at.x < 0. || at.y < 0. || at.x > 1. || at.y > 1.) k = vec4(0.);
  color = vec4(c * (1. - k.a) + k.rgb, 1.);
}`.replace('GX', '256.').replace('GY', '160.');

export async function loadAir(url) { // the file is stored column by column, because that packs smaller
  const rows = 640 * 320, file = await fetch(url), raw = new Uint8Array(await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), out = new Uint8Array(rows * 4);
  for (let c = 0; c < 4; c++) for (let r = 0; r < rows; r++) out[r * 4 + c] = raw[c * rows + r];
  return new Uint16Array(out.buffer);
}

// How strongly every piece of the car has to push back, so that no air passes through it.
function answers(air) {
  const half = (h) => { const e = h >> 10 & 31, m = h & 1023, s = h >> 15 ? -1 : 1; return e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -14 * m / 1024; };
  const F = new Float32Array(640 * 320); for (let i = 0; i < F.length; i++) F[i] = half(air[i * 2]);
  const wind = (x, y) => { const q = Math.min(638, Math.max(0, (x + 6.4) / .02 - .5)), r = Math.min(318, Math.max(0, y / .0175 - .5)), i = q | 0, j = r | 0, a = q - i, b = r - j, o = j * 640 + i; return (F[o] * (1 - a) + F[o + 1] * a) * (1 - b) + (F[o + 640] * (1 - a) + F[o + 641] * a) * b + y; };
  const X = new Float64Array(N), Y = new Float64Array(N), L = new Float64Array(N), push = new Float64Array(N); for (let i = 0; i < N; i++) [X[i], Y[i], L[i]] = PIECES.slice(i * 3, i * 3 + 3);
  // the table that turns a leak into a push, worked out once
  const A = Array.from({ length: N }, (_, i) => { const r = new Float64Array(2 * N); for (let j = 0; j < N; j++) r[j] = i === j ? L[j] * (Math.log(L[j] / 2) - 1 - Math.log(2 * Y[j])) : L[j] * .5 * Math.log(((X[i] - X[j]) ** 2 + (Y[i] - Y[j]) ** 2) / ((X[i] - X[j]) ** 2 + (Y[i] + Y[j]) ** 2)); r[N + i] = 1; return r; });
  for (let c = 0; c < N; c++) { let p = c; for (let r = c + 1; r < N; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; const d = A[c][c]; for (let k = c; k < 2 * N; k++) A[c][k] /= d; for (let r = 0; r < N; r++) { const q = A[r][c]; if (r !== c && q) for (let k = c; k < 2 * N; k++) A[r][k] -= q * A[c][k]; } }
  const back = A.map((r) => r.slice(N)), leak = new Float64Array(N);
  const car = (x, y) => { let s = 0; for (let j = 0; j < N; j++) { const a = (x - X[j]) ** 2; s += push[j] * L[j] * .5 * Math.log((a + (y - Y[j]) ** 2 + 4e-4) / (a + (y + Y[j]) ** 2 + 4e-4)); } return s; };
  return (cx, cy, R, rounds) => {
    const near = (x, y) => { const dx = x - cx, dy = y - cy, k = R * R / Math.max(dx * dx + dy * dy, R * R); return [cx + dx * k, cy + dy * k]; }, one = (p) => wind(p[0], p[1]) + car(p[0], p[1]);
    for (let n = 0; n < rounds; n++) {
      const e = one([cx, cy]), road = (x, y) => one(near(x, -y)) - e, all = (p) => one(p) + road(p[0], p[1]), mid = all([cx, cy]);
      for (let i = 0; i < N; i++) leak[i] = road(X[i], Y[i]) - all(near(X[i], Y[i])) + mid;
      for (let i = 0; i < N; i++) { let s = 0; const r = back[i]; for (let j = 0; j < N; j++) s -= r[j] * leak[j]; push[i] = s; }
    }
    return push;
  };
}

// Where the body can be: outside the car and above the road. It slides along them.
const SOLID = CARS.formel.map((q) => q.p);
function free(x, y, R) {
  const edge = (p) => { let best = 1e9, bx = 0, by = 0, within = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [ax, ay] = p[j], ex = p[i][0] - ax, ey = p[i][1] - ay, k = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1))), qx = ax + ex * k, qy = ay + ey * k, d = Math.hypot(x - qx, y - qy); if (d < best) { best = d; bx = qx; by = qy; } if ((ay > y) !== (p[i][1] > y) && x < ex * (y - ay) / ey + ax) within = !within; } return [within ? -best : best, bx, by]; };
  y = Math.max(y, R); while (SOLID.some((p) => edge(p)[0] < 0)) y += .02;
  for (let n = 0; n < 5; n++) { let hit = null; for (const p of SOLID) { const e = edge(p); if (e[0] < R && (!hit || e[0] < hit[0])) hit = e; } if (!hit) break; if (hit[0] < .01) { y += .05; continue; } const d = hit[0]; x = hit[1] + (x - hit[1]) / d * R; y = Math.max(R, hit[2] + (y - hit[2]) / d * R); }
  while (SOLID.some((p) => edge(p)[0] < R - .004)) y += .01;
  return [x, y];
}

export async function windtunnel(canvas) {
  const gl = context(canvas), air = await loadAir('/scenes/air-formel.bin'), flat = (more) => `void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2) * 2.; ${more} gl_Position = vec4(q * 2. - 1., 0., 1.); }`;
  const lines = program(gl, flat(''), FRAGMENT), answer = program(gl, 'out vec2 at;\n' + flat('at = q;'), ANSWER), small = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
  const sheets = ['air', 'car', 'answer'].map((_, i) => { gl.activeTexture(gl.TEXTURE0 + i); const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); return x; });
  gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, 640, 320, 0, gl.RG, gl.HALF_FLOAT, air);
  gl.activeTexture(gl.TEXTURE2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 256, 160, 0, gl.RGBA, gl.HALF_FLOAT, null);
  const target = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sheets[2], 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.useProgram(lines.p); ['air', 'car', 'answer'].forEach((n, i) => gl.uniform1i(lines.u(n), i)); gl.uniform1fv(lines.u('levels'), LEVELS); gl.useProgram(answer.p); gl.uniform1i(answer.u('air'), 0); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const solve = answers(air), sheet = document.createElement('canvas'), pen = sheet.getContext('2d'), pieces = new Float32Array(N * 4), body = { x: -.6, y: 1.9, grip: 0, clock: 0 }; let last = 0, first = true;

  return (t, since, mouse) => {
    const [W, H] = fit(gl, 2), dt = Math.min(.05, Math.max(0, t - last)), wide = canvas.clientWidth > 600; last = t;
    const w = wide ? 9.7 : 7.6, h = w * H / W, view = [wide ? -5.5 : -3.9, -h * (wide ? .17 : .1), w, h], dpr = W / canvas.clientWidth, thin = Math.max(1.25, dpr * 1.25), s = W / w, R = BODY + SPACE;

    // the body follows the mouse. Without the mouse it drifts on over the car from where it was
    let to; if (mouse) { to = [view[0] + mouse.x / canvas.clientWidth * w, view[1] + (1 - mouse.y / canvas.clientHeight) * h]; body.grip = 1; }
    else { if (body.grip > .5) body.clock = 0; body.grip = Math.max(0, body.grip - dt * .8); body.clock += dt; to = [-.3 + 2.5 * Math.sin(body.clock * .26 - .3), 1.75 + .5 * Math.sin(body.clock * .41)]; }
    to = free(to[0], to[1], R); const e = dt ? 1 - Math.exp(-dt * (mouse ? 13 : .9)) : mouse || first ? 1 : 0;
    [body.x, body.y] = free(body.x + (to[0] - body.x) * e, body.y + (to[1] - body.y) * e, R);
    const push = solve(body.x, body.y, BODY, first ? 14 : 3), place4 = [body.x, body.y, BODY, 0], frame = [view[0] - .15, -.15, w + .3, h + view[1] + .3]; first = false;
    for (let i = 0; i < N; i++) { pieces[i * 4] = PIECES[i * 3]; pieces[i * 4 + 1] = PIECES[i * 3 + 1]; pieces[i * 4 + 3] = push[i] * PIECES[i * 3 + 2] * .5; }

    // the car, on a sheet that is just big enough for it
    const cw = Math.ceil(5.9 * s), ch = Math.ceil(1.15 * s), place = [Math.round((-3.15 - view[0]) * s) / s + view[0], Math.round((-.05 - view[1]) * s) / s + view[1], cw / s, ch / s];
    if (sheet.width !== cw || sheet.height !== ch) { sheet.width = cw; sheet.height = ch; } else pen.clearRect(0, 0, cw, ch);
    paintCar(pen, 'formel', (x) => (x - place[0]) * s, (y) => ch - (y - place[1]) * s, s, thin, t * WIND);
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    if (small) { gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, 256, 160); gl.useProgram(answer.p); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null); gl.uniform4f(answer.u('body'), ...place4); gl.uniform4f(answer.u('frame'), ...frame); gl.uniform4fv(answer.u('piece'), pieces); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, sheets[2]); gl.viewport(0, 0, W, H); }
    gl.useProgram(lines.p); const u = lines.u; gl.uniform4f(u('body'), ...place4); gl.uniform4f(u('frame'), ...frame);
    gl.uniform4f(u('view'), ...view); gl.uniform4f(u('place'), ...place); gl.uniform2f(u('size'), W, H); gl.uniform1f(u('t'), t); gl.uniform1f(u('thin'), thin);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
