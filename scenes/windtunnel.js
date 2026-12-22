// Wind tunnel: air over a racing car. A ball hangs in the air, and the lines bend around it.
// The mouse moves the ball. Without the mouse it drifts on from where it was.
// The flow over the car is solved beforehand (air.bin). The ball is added exactly, with the circle theorem.
import { context, program, fit } from './gl.js';

// ---- the knobs ----
const LINES = 32;        // how many lines
const WIND = .30;        // how fast the light runs along the lines
const REST = .27;        // brightness of the lines between two lights
const BALL = .082;       // size of the ball
const FAST = [1.14, 1.5]; // from which speed the air turns orange, and when it is fully orange

// height of the car and of the air behind it, every 4 cm of the model
const BODY = [0,0,0,0,0,0,.010,.045,.074,.087,.098,.120,.147,.154,.142,.135,.136,.140,.144,.152,.167,.186,.199,.196,.184,.173,.167,.169,.178,.190,.202,.210,.210,.204,.193,.180,.166,.150,.134,.118,.102,.087,.072,.058,.046,.035,.026,.019,.013,.008,.004,.001,0,0,0,0,0,0,0,0,0];
const body = (x) => { const i = Math.min(59.99, Math.max(0, x / .04)), k = Math.floor(i); return BODY[k] + (BODY[k + 1] - BODY[k]) * (i - k); };

const FRAGMENT = `
uniform sampler2D air, car;
uniform vec4 view;   // left, bottom, width, height
uniform vec4 ball;   // x, y, size, how visible
uniform vec2 size; uniform float t, thin;
out vec4 color;
const vec3 ORANGE = vec3(1., .565, .25);
vec2 field(vec2 p) { // stream function and potential, smoothed over 16 points
  vec2 q = vec2((p.x + .4) / 3., max(p.y, .0025) / 1.5) * vec2(600., 300.) - .5, f = fract(q); q -= f;
  vec2 a = 1. - f, w0 = a * a * a / 6., w3 = f * f * f / 6., w1 = 2. / 3. - .5 * f * f * (2. - f), w2 = 1. - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (q - .5 + w1 / g0) / vec2(600., 300.) , h1 = (q + 1.5 + w3 / g1) / vec2(600., 300.);
  vec2 v = g0.y * (g0.x * texture(air, h0).rg + g1.x * texture(air, vec2(h1.x, h0.y)).rg) + g1.y * (g0.x * texture(air, vec2(h0.x, h1.y)).rg + g1.x * texture(air, h1).rg);
  return v + vec2(p.y, p.x);
}
vec2 flow(vec2 p) {
  vec2 a = field(p); if (ball.z < .001) return a;
  vec2 d = p - ball.xy, m = ball.xy + d * ball.z * ball.z / max(dot(d, d), ball.z * ball.z * .6), b = field(m), c = field(ball.xy);
  return a + vec2((c.x - b.x) * (1. - exp(-max(a.x, 0.) / .045)), b.y - c.y);
}
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  vec2 uv = gl_FragCoord.xy / size, p = view.xy + uv * view.zw; float px = view.z / size.x;
  vec3 c = vec3(0.);
  if (p.y > 0.) {
    const float e = .006; vec2 f = flow(p);
    vec2 g = vec2(flow(p + vec2(e, 0.)).x - flow(p - vec2(e, 0.)).x, flow(p + vec2(0., e)).x - flow(p - vec2(0., e)).x) / (2. * e);
    float v = length(g), psi = max(f.x, 1e-4), q = ${LINES.toFixed(1)} * pow(psi, .78), id = floor(q), slope = ${(LINES * .78).toFixed(2)} * pow(psi, -.22) * v;
    float far = abs(q - id - .5) / max(slope * px, 1e-5), line = 1. - smoothstep(thin * .5 - .5, thin * .5 + .6, far);
    float run = fract(f.y * .8 + hash(id) - t * ${WIND.toFixed(3)} * (.9 + .2 * hash(id + 9.))), glow = pow(run, 3.) * smoothstep(1., .97, run);
    float hot = smoothstep(${FAST[0].toFixed(2)}, ${FAST[1].toFixed(2)}, v), calm = smoothstep(.0, .75, v);
    vec3 tone = mix(vec3(.80, .83, .88), ORANGE, hot);
    c = tone * line * (${REST.toFixed(2)} + .75 * glow + .6 * hot) * mix(.35, 1., calm) * smoothstep(.004, .02, psi);
  } else {
    // the road runs past underneath
    float road = 1. - smoothstep(0., px * 1.2, abs(p.y + px) - thin * px * .5); c = vec3(.55) * road;
    float y = abs(p.y + .016); c += vec3(.32) * (1. - smoothstep(thin * px * .7, thin * px * .7 + px, y)) * step(fract(p.x / .17 - t * ${(WIND / .8 / .17).toFixed(3)}), .42);
  }
  // the ball
  float r = length(p - ball.xy) - ball.z; float inside = 1. - smoothstep(-px, px, r); vec2 n = (p - ball.xy) / max(ball.z, .001);
  c = mix(c, vec3(.035 + .10 * smoothstep(1.1, .0, length(n - vec2(-.35, .5)))), inside);
  c += vec3(.92) * (1. - smoothstep(thin * px * .5, thin * px * .5 + px, abs(r + px))) * ball.w;
  vec4 k = texture(car, vec2(uv.x, 1. - uv.y)); c = c * (1. - k.a) + k.rgb;
  color = vec4(c, 1.);
}`;

// the car, drawn once at the size of the screen; the wheels are drawn on top of it
function paint(x, W, H, view, thin) {
  const s = W / view[2], X = (v) => (v / 1000 - view[0]) * s, Y = (v) => H - ((960 - v) / 1000 - view[1]) * s;
  const line = Math.max(1, thin * .9);
  const shape = (d, fill, stroke, width = line) => {
    x.beginPath(); for (const [k, ...a] of d) x[{ M: 'moveTo', L: 'lineTo', C: 'bezierCurveTo', Q: 'quadraticCurveTo' }[k]](...a.map((v, i) => i % 2 ? Y(v) : X(v)));
    if (fill) { x.closePath(); x.fillStyle = fill; x.fill(); } if (stroke) { x.strokeStyle = stroke; x.lineWidth = width; x.stroke(); }
  };
  x.clearRect(0, 0, W, H); x.lineJoin = x.lineCap = 'round';
  const paintwork = x.createLinearGradient(0, Y(765), 0, Y(925)); paintwork.addColorStop(0, '#2b2c2e'); paintwork.addColorStop(.45, '#141516'); paintwork.addColorStop(1, '#070707');
  const EDGE = '#b9bcc1';
  // rear wing with its plate
  shape([['M', 1152, 768], ['L', 1248, 764], ['L', 1250, 846], ['L', 1172, 850], ['L', 1148, 820]], '#0b0b0c', '#6d7075');
  shape([['M', 1152, 802], ['C', 1190, 806, 1215, 792, 1243, 766]], null, EDGE, line * 2.2);
  shape([['M', 1100, 838], ['L', 1186, 862], ['L', 1190, 876], ['L', 1160, 880]], '#0b0b0c', '#6d7075');
  // front wing
  shape([['M', 292, 912], ['C', 340, 912, 385, 902, 432, 880]], null, EDGE, line * 2.2);
  shape([['M', 352, 892], ['C', 385, 884, 415, 876, 446, 868]], null, EDGE, line * 1.6);
  // body: nose, cockpit, air box, engine cover, floor
  shape([['M', 372, 890], ['C', 430, 872, 500, 852, 580, 846], ['C', 640, 840, 690, 834, 738, 829], ['C', 748, 846, 772, 850, 788, 838], ['C', 798, 828, 798, 806, 808, 796], ['C', 818, 788, 832, 789, 842, 800],
    ['C', 850, 800, 852, 772, 872, 768], ['C', 900, 764, 960, 792, 1010, 814], ['C', 1050, 832, 1090, 842, 1140, 856], ['L', 1120, 890], ['L', 1010, 917], ['L', 664, 917], ['C', 610, 912, 560, 900, 500, 898], ['C', 440, 898, 400, 898, 372, 890]], paintwork, EDGE);
  shape([['M', 806, 800], ['C', 802, 816, 806, 832, 818, 838]], null, '#6d7075');
  shape([['M', 700, 868], ['C', 780, 862, 860, 852, 905, 872], ['C', 940, 886, 990, 892, 1040, 886]], null, '#4b4d51');
}

export async function windtunnel(canvas) {
  const gl = context(canvas), rows = 600 * 300;
  const packed = await fetch('/scenes/air.bin'), raw = new Uint8Array(await new Response(packed.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const air = new Uint8Array(rows * 4); for (let c = 0; c < 4; c++) for (let r = 0; r < rows; r++) air[r * 4 + c] = raw[c * rows + r];
  const { u } = program(gl, 'void main() { gl_Position = vec4(vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1., 0., 1.); }', FRAGMENT);
  for (const [i, name] of ['air', 'car'].entries()) {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.uniform1i(u(name), i);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    if (!i) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, 600, 300, 0, gl.RG, gl.HALF_FLOAT, new Uint16Array(air.buffer));
  }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const sheet = document.createElement('canvas'), pen = sheet.getContext('2d');
  const ball = { x: .95, y: .62, size: 1, grip: 0, clock: 0 };
  let last = 0, drawn = '';

  return (t, since, mouse) => {
    const [W, H] = fit(gl, 2), dt = Math.min(.05, Math.max(0, t - last)), wide = canvas.clientWidth > 600; last = t;
    const w = wide ? 1.7 : 1.5, h = w * H / W, view = [wide ? -.06 : .06, wide ? -h * .17 : -h * .1, w, h], dpr = W / canvas.clientWidth, thin = Math.max(1.25, dpr * 1.25);

    // where the ball wants to be
    let to;
    if (mouse) { to = [view[0] + mouse.x / canvas.clientWidth * w, view[1] + (1 - mouse.y / canvas.clientHeight) * h]; ball.grip = 1; }
    else {
      if (ball.grip > .5) ball.clock = 0;
      ball.grip = Math.max(0, ball.grip - dt * .8); ball.clock += dt;
      to = [.98 + .42 * Math.sin(ball.clock * .23), .56 + .15 * Math.sin(ball.clock * .37 + .6)];
    }
    // it glides over the car instead of touching it
    const r = BALL; let floor = r + .035; for (let a = -1; a <= 1; a += .25) floor = Math.max(floor, body(to[0] + a * r) + Math.sqrt(1 - a * a) * r + .03);
    to[1] = Math.max(to[1], floor);
    const e = dt ? 1 - Math.exp(-dt * (mouse ? 11 : .9)) : mouse ? 1 : 0; ball.x += (to[0] - ball.x) * e; ball.y += (to[1] - ball.y) * e;

    const key = W + ' ' + H;
    if (drawn !== key) { drawn = key; sheet.width = W; sheet.height = H; }
    paint(pen, W, H, view, thin);
    // turning wheels
    const s = W / w; for (const cx of [.511, 1.111]) {
      const X = (cx - view[0]) * s, Y = H - (.071 - view[1]) * s, R = .071 * s;
      pen.beginPath(); pen.arc(X, Y, R, 0, 7); pen.fillStyle = '#060606'; pen.fill(); pen.lineWidth = thin; pen.strokeStyle = '#b9bcc1'; pen.stroke();
      pen.beginPath(); pen.arc(X, Y, R * .62, 0, 7); pen.strokeStyle = '#7d8085'; pen.stroke();
      pen.beginPath(); for (let i = 0; i < 5; i++) { const a = -t * 2.6 + i * 1.2566; pen.moveTo(X + Math.cos(a) * R * .14, Y - Math.sin(a) * R * .14); pen.lineTo(X + Math.cos(a) * R * .62, Y - Math.sin(a) * R * .62); } pen.stroke();
    }
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    gl.uniform4f(u('view'), ...view); gl.uniform4f(u('ball'), ball.x, ball.y, r, 1); gl.uniform2f(u('size'), W, H); gl.uniform1f(u('t'), t); gl.uniform1f(u('thin'), thin);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
