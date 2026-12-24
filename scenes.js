// 3D scenes. The streams of light show live results from grader.js. The project scenes show solver
// output: waves are computed live by sim.js (from wave-lab); the rest is exported from
// heatfv, odekit and fem-poisson.
import * as THREE from "./assets/vendor/three.module.min.js";
import { aiScenes } from "./ai-scenes.js?v=20";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
let paused = reduce;

// One color scale for every scene: black, graphite, silver, orange.
const STOPS = [[0, "#10302a"], [0.35, "#5b616a"], [0.62, "#c5d3c8"], [0.8, "#ffc533"], [1, "#fff0c2"]];
const LUT = new Float32Array(256 * 3);
for (let i = 0; i < 256; i++) {
  const t = i / 255;
  let k = 0;
  while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k++;
  const c = new THREE.Color(STOPS[k][1]).lerp(new THREE.Color(STOPS[k + 1][1]), (t - STOPS[k][0]) / (STOPS[k + 1][0] - STOPS[k][0]));
  c.toArray(LUT, i * 3);
}
function paint(array, offset, t) {
  const i = Math.max(0, Math.min(255, (t * 255) | 0)) * 3;
  array[offset] = LUT[i]; array[offset + 1] = LUT[i + 1]; array[offset + 2] = LUT[i + 2];
}

function lights(scene) {
  scene.add(new THREE.HemisphereLight(0xdfe5ee, 0x0a211c, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 3.2);
  key.position.set(-30, 50, -30);
  const fill = new THREE.DirectionalLight(0xcfd6e0, 1.1);
  fill.position.set(40, 30, 50);
  scene.add(key, fill);
}

const load = (name) => fetch(`assets/data/${name}.json`).then((r) => {
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r.json();
});

const builders = {};

const ORANGE = new THREE.Color(0xffc533), SILVER = new THREE.Color(0xeee6d2), STEEL = new THREE.Color(0x4b7768);
// Simple repeatable random numbers, so each scene behaves the same on every visit.
function dice(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }

// Soft glowing dots with their own color and size (in scene units).
function dots(n) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  const scale = { value: 500 }, mesh = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { uScale: scale }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "attribute vec3 aColor; attribute float aSize; uniform float uScale; varying vec3 vColor; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = aSize * uScale / -p.z; vColor = aColor; }",
    fragmentShader: "varying vec3 vColor; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vColor, smoothstep(1.0, 0.0, d) * 0.4 + smoothstep(0.5, 0.36, d));\n#include <colorspace_fragment>\n}",
  }));
  const view = new THREE.Vector2();
  mesh.onBeforeRender = (renderer, _, camera) => { scale.value = (renderer.getDrawingBufferSize(view).y * camera.projectionMatrix.elements[5]) / 2; };
  mesh.frustumCulled = false;
  return { mesh, set(i, x, y, z, c, light, w) { pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; col[i * 3] = c.r * light; col[i * 3 + 1] = c.g * light; col[i * 3 + 2] = c.b * light; size[i] = w; }, send() { for (const k of ["position", "aColor", "aSize"]) geo.attributes[k].needsUpdate = true; } };
}

// Glowing line segments whose brightness can change every frame.
function strands(n) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 6), col = new Float32Array(n * 6);
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  mesh.frustumCulled = false;
  return { mesh,
    place(i, a, b) { pos.set(a, i * 6); pos.set(b, i * 6 + 3); },
    copy(i, from, at) { for (let q = 0, o = i * 6; q < 6; q++) pos[o + q] = from[at + q]; },
    light(i, end, c, k) { const o = i * 6 + end * 3; col[o] = c.r * k; col[o + 1] = c.g * k; col[o + 2] = c.b * k; },
    send() { geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true; } };
}

function caption(root, string, x, y, z, size = 1.15) {
  const t = tag(string);
  t.scale.multiplyScalar(size); t.position.set(x, y, z);
  root.add(t);
}

// The four solvers, each shown doing its work. `say` writes the live readout under the view.
Object.assign(builders, {
  // wave-lab: a wave meets two slits, and the pattern builds up on the screen behind them.
  async wave(root, say) {
    const NX = 176, NY = 108, SLIT = 64, SCREEN = NX - 20, MID = NY / 2, sim = new WaveSim(NX, NY, { courant: 0.5 }), n = NX * NY;
    sim.setAbsorbingEdges(16);
    for (let y = 0; y < NY; y++) if (Math.abs(Math.abs(y - MID) - 13) > 3) for (let x = SLIT; x < SLIT + 3; x++) sim.wall[sim.index(x, y)] = 1;
    const field = new Float32Array(n), map = new THREE.DataTexture(field, NX, NY, THREE.RedFormat, THREE.FloatType), home = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) home.set([(i % NX) - NX / 2, 0, ((i / NX) | 0) - NY / 2], i * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(home, 3));
    const scale = { value: 500 }, sea = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map }, uScale: scale }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform sampler2D uMap; uniform float uScale; varying float vH;
        void main() {
          vH = texture2D(uMap, (position.xz + vec2(${NX / 2 + 0.5}, ${NY / 2 + 0.5})) / vec2(${NX}.0, ${NY}.0)).r;
          vec4 p = modelViewMatrix * vec4(position.x, clamp(vH, -1.3, 1.3) * 8.0, position.z, 1.0);
          gl_Position = projectionMatrix * p;
          gl_PointSize = (0.62 + 0.75 * min(1.0, abs(vH))) * uScale / -p.z;
        }`,
      fragmentShader: `varying float vH;
        void main() {
          float a = min(1.0, abs(vH) * 1.5), d = length(gl_PointCoord - 0.5);
          vec3 c = vH > 0.0 ? mix(vec3(0.40, 0.44, 0.50), vec3(1.0, 0.77, 0.20), smoothstep(0.12, 0.62, vH)) : vec3(0.62, 0.68, 0.76);
          gl_FragColor = vec4(c, smoothstep(0.5, 0.3, d) * (0.2 + 0.8 * a));
        }`,
    }));
    sea.frustumCulled = false;
    const size = new THREE.Vector2();
    sea.onBeforeRender = (renderer, _, camera) => { scale.value = (0.6 * renderer.getDrawingBufferSize(size).y * camera.projectionMatrix.elements[5]) / 2; };
    const dark = new THREE.MeshBasicMaterial({ color: 0x1d2024 }), edge = new THREE.LineBasicMaterial({ color: 0xeee6d2 });
    for (const [a, b] of [[0, MID - 16], [MID - 10, MID + 10], [MID + 16, NY]]) {
      const g = new THREE.BoxGeometry(2.4, 12, b - a), w = new THREE.Mesh(g, dark);
      w.position.set(SLIT + 1 - NX / 2, 1, (a + b) / 2 - NY / 2);
      const l = new THREE.LineSegments(new THREE.EdgesGeometry(g), edge);
      l.position.copy(w.position); root.add(w, l);
    }
    const bars = strands((NY - 12) * 3), sum = new Float32Array(NY);
    root.add(sea, bars.mesh);
    caption(root, "two slits", SLIT - NX / 2, 17, -NY / 2 - 2, 3.1); caption(root, "pattern", SCREEN + 12 - NX / 2, 46, 0, 3.1);
    root.scale.setScalar(0.52);
    root.position.y = -4;
    let carry = 0, since = 0, peak = 1e-9;
    const step = () => {
      const v = 0.75 * Math.min(1, sim.steps / 60) * Math.sin((2 * Math.PI * 0.5 * sim.steps) / 12);
      for (let y = 18; y < NY - 18; y++) sim.u[sim.index(20, y)] = v;
      sim.step();
      if (sim.steps > 330) { since++; for (let y = 0; y < NY; y++) sum[y] += sim.u[sim.index(SCREEN, y)] ** 2; }
    };
    const draw = () => {
      field.set(sim.u); map.needsUpdate = true;
      peak = Math.max(1e-9, ...sum);
      const grown = 1 - Math.exp(-since / 220), X = SCREEN + 12 - NX / 2;
      for (let y = 6; y < NY - 6; y++) for (let k = 0; k < 3; k++) {
        const i = (y - 6) * 3 + k, q = sum[y] / peak, z = y + k / 3 - NY / 2;
        bars.place(i, [X, 0, z], [X, 1 + 38 * q * grown, z]);
        bars.light(i, 0, ORANGE, 0.12 + 0.3 * q); bars.light(i, 1, ORANGE, 0.2 + 0.75 * q);
      }
      bars.send();
      say(`Step ${sim.steps}. ${since ? "Pattern building on the screen" : "Wave moving toward the slits"}`);
    };
    for (let i = 0; i < 620; i++) step();
    draw();
    return { radius: 108, tilt: 0.5, yaw: -0.5, sway: 0.4, dispose: () => map.dispose(), update(dt) {
      carry = Math.min(5, carry + dt * 110);
      for (; carry >= 1; carry--) step();
      if (sim.steps > 1900) { sim.reset(); sum.fill(0); since = 0; }
      draw();
    } };
  },

  // heatfv: heat leaves the source and follows the computed flux, the conductivity times the
  // slope of the temperature. The thin lines join points of equal temperature.
  async heat(root, say) {
    const d = await load("heat"), { nx, ny } = d, t = d.v.map((v) => (v - d.min) / (d.max - d.min)), W = 66, D = 33, TALL = 19;
    const X = (x) => (x / (nx - 1) - 0.5) * W, Z = (y) => (0.5 - y / (ny - 1)) * D, Y = (h) => h * TALL - 9;
    const value = (x, y) => { const i = Math.max(0, Math.min(nx - 2, x | 0)), j = Math.max(0, Math.min(ny - 2, y | 0)), a = x - i, b = y - j, o = j * nx + i; return (t[o] * (1 - a) + t[o + 1] * a) * (1 - b) + (t[o + nx] * (1 - a) + t[o + nx + 1] * a) * b; };
    const lines = [], LEVELS = 26;
    for (let l = 1; l < LEVELS; l++) {
      const h = l / LEVELS;
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], hits = [];
        for (let k = 0; k < 4; k++) {
          const a = q[k], b = q[(k + 1) % 4], u = t[a[1] * nx + a[0]], v = t[b[1] * nx + b[0]];
          if (u < h !== v < h) { const f = (h - u) / (v - u); hits.push([X(a[0] + f * (b[0] - a[0])), Y(h), Z(a[1] + f * (b[1] - a[1]))]); }
        }
        for (let k = 0; k + 1 < hits.length; k += 2) lines.push([hits[k], hits[k + 1], h]);
      }
    }
    const iso = strands(lines.length), heatColor = (h, c) => c.copy(STEEL).lerp(SILVER, Math.min(1, h * 1.1)).lerp(ORANGE, Math.max(0, (h - 0.72) / 0.28)), c = new THREE.Color();
    lines.forEach(([a, b, h], i) => { iso.place(i, a, b); heatColor(h, c); iso.light(i, 0, c, 0.7); iso.light(i, 1, c, 0.7); });
    iso.send();
    // Outline of the plate and of the aluminium insert, which conducts heat 4.5 times better than the steel.
    const IX = [0.08, 0.16].map((v) => (v / 0.2) * nx - 0.5), IY = [0.035, 0.065].map((v) => (v / 0.1) * ny - 0.5), ring = [];
    const trace = (x0, y0, x1, y1, lift) => { const e = [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]]; for (const [a, b, p, q] of e) for (let k = 0; k < 40; k++) { const m = (f) => { const x = a + (p - a) * f, y = b + (q - b) * f; return [X(x), Y(value(x, y)) + lift, Z(y)]; }; ring.push([m(k / 40), m((k + 1) / 40)]); } };
    trace(0, 0, nx - 1, ny - 1, 0); trace(IX[0], IY[0], IX[1], IY[1], 0.15);
    const rim = strands(ring.length);
    ring.forEach(([a, b], i) => { rim.place(i, a, b); for (const e of [0, 1]) rim.light(i, e, SILVER, i < 160 ? 0.6 : 1); });
    rim.send();
    const N = 950, rnd = dice(9), flow = strands(N), heads = dots(N), p = Array.from({ length: N }, () => ({}));
    root.add(iso.mesh, rim.mesh, flow.mesh, heads.mesh);
    caption(root, "metal insert", X(nx * 0.6), 15.5, 0, 1.25);
    const born = (q) => { const a = rnd() * Math.PI * 2, r = 4.6 * Math.sqrt(rnd()); q.x = 0.3 * nx - 0.5 + Math.cos(a) * r; q.y = 0.5 * ny - 0.5 + Math.sin(a) * r; q.age = 0; q.life = 5 + rnd() * 5; };
    const move = (q, dt) => {
      const inside = q.x > IX[0] && q.x < IX[1] && q.y > IY[0] && q.y < IY[1], k = inside ? 4.55 : 1;
      const gx = -k * (value(q.x + 0.6, q.y) - value(q.x - 0.6, q.y)), gy = -k * (value(q.x, q.y + 0.6) - value(q.x, q.y - 0.6)), g = Math.hypot(gx, gy) + 1e-7, v = 62 * Math.sqrt(g) * dt;
      q.vx = gx / g; q.vy = gy / g; q.s = Math.sqrt(g); q.x += q.vx * v; q.y += q.vy * v; q.age += dt;
      if (q.age > q.life || q.x < 0 || q.y < 0 || q.x > nx - 1 || q.y > ny - 1) born(q);
    };
    p.forEach((q) => { born(q); const start = rnd() * q.life; for (let a = 0; a < start; a += 0.05) move(q, 0.05); });
    const draw = () => {
      p.forEach((q, i) => {
        const h = value(q.x, q.y), back = Math.min(4.5, 1 + q.s * 14), x = Math.max(0, Math.min(nx - 1, q.x - (q.vx || 0) * back)), y = Math.max(0, Math.min(ny - 1, q.y - (q.vy || 0) * back)), on = Math.min(1, q.age * 3, (q.life - q.age) * 2);
        flow.place(i, [X(q.x), Y(h) + 0.35, Z(q.y)], [X(x), Y(value(x, y)) + 0.35, Z(y)]);
        flow.light(i, 0, ORANGE, on * 0.8); flow.light(i, 1, ORANGE, 0);
        heads.set(i, X(q.x), Y(h) + 0.35, Z(q.y), ORANGE, on * 0.6, 0.55);
      });
      flow.send(); heads.send();
    };
    draw();
    say("Source at 40 °C, left edge held at 20 °C");
    return { radius: 80, tilt: 0.62, yaw: -0.32, sway: 0.5, update(dt) { p.forEach((q) => move(q, dt)); draw(); } };
  },

  // odekit: many paths of the Lorenz system, stepped with RK4. They start almost at the same
  // point and turn orange as they separate from the first one.
  async lorenz(root, say) {
    const d = await load("lorenz"), trace = strands(d.p.length / 3 - 1), P = (i) => [d.p[i * 3], d.p[i * 3 + 2] - 25, d.p[i * 3 + 1]];
    for (let i = 0; i < d.p.length / 3 - 1; i++) { trace.place(i, P(i), P(i + 1)); trace.light(i, 0, STEEL, 0.28); trace.light(i, 1, STEEL, 0.28); }
    trace.send();
    const N = 260, M = 24, GAP = 0.01, state = new Float64Array(N * 3), past = new Float32Array(N * (M + 1) * 3), tails = strands(N * M), heads = dots(N), c = new THREE.Color();
    root.add(trace.mesh, tails.mesh, heads.mesh);
    const f = (x, y, z) => [10 * (y - x), x * (28 - z) - y, x * y - (8 / 3) * z];
    const rk4 = (i, h) => {
      const x = state[i], y = state[i + 1], z = state[i + 2], a = f(x, y, z), b = f(x + (h / 2) * a[0], y + (h / 2) * a[1], z + (h / 2) * a[2]), q = f(x + (h / 2) * b[0], y + (h / 2) * b[1], z + (h / 2) * b[2]), e = f(x + h * q[0], y + h * q[1], z + h * q[2]);
      for (let k = 0; k < 3; k++) state[i + k] += (h / 6) * (a[k] + 2 * b[k] + 2 * q[k] + e[k]);
    };
    const rnd = dice(21), fade = Array.from({ length: M + 1 }, (_, k) => 0.42 * (1 - k / M) ** 1.5);
    let time = 0, carry = 0;
    const note = () => { for (let i = 0; i < N; i++) { const o = i * (M + 1) * 3; past.copyWithin(o + 3, o, o + M * 3); past[o] = state[i * 3]; past[o + 1] = state[i * 3 + 2] - 25; past[o + 2] = state[i * 3 + 1]; } };
    const advance = () => { for (let k = 0; k < 2; k++) for (let i = 0; i < N; i++) rk4(i * 3, 0.0065); time += 0.013; note(); };
    const begin = () => { for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) state[i * 3 + k] = [-7.2, -11.6, 18.4][k] + (i ? (rnd() - 0.5) * 2 * GAP : 0); time = 0; for (let k = 0; k <= M; k++) note(); };
    const draw = () => {
      let total = 0;
      for (let i = 0; i < N; i++) {
        const far = Math.hypot(state[i * 3] - state[0], state[i * 3 + 1] - state[1], state[i * 3 + 2] - state[2]), o = i * (M + 1) * 3;
        total += far;
        c.copy(SILVER).lerp(ORANGE, Math.min(1, far / 9));
        for (let k = 0; k < M; k++) {
          const a = o + k * 3, j = i * M + k;
          tails.copy(j, past, a);
          tails.light(j, 0, c, fade[k]); tails.light(j, 1, c, fade[k + 1]);
        }
        heads.set(i, past[o], past[o + 1], past[o + 2], c, 0.7, 0.8);
      }
      tails.send(); heads.send();
      const mean = total / (N - 1);
      say(`${N} paths started 0.01 apart. Now ${mean < 1 ? mean.toFixed(2) : mean.toFixed(0)} apart`);
    };
    begin();
    while (time < 7.6) advance();
    draw();
    return { radius: 72, tilt: 0.1, yaw: -0.55, sway: 0.4, update(dt) { carry = Math.min(3, carry + dt * 60); for (; carry >= 1; carry--) advance(); if (time > 17) begin(); draw(); } };
  },

  // fem-poisson: the domain is cut into triangles, they join, and the equation is solved on them.
  // Then it starts again with smaller triangles, and the peak value settles.
  async fem(root, say) {
    const LEVELS = [3, 6, 12, 22], MAX = 6 * 22 * 22, SIDE = 21, TALL = 17, rnd = dice(13);
    const net = strands(MAX * 3), fill = new THREE.BufferGeometry(), fp = new Float32Array(MAX * 9), fc = new Float32Array(MAX * 9);
    fill.setAttribute("position", new THREE.BufferAttribute(fp, 3)); fill.setAttribute("color", new THREE.BufferAttribute(fc, 3));
    const body = new THREE.Mesh(fill, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));
    body.frustumCulled = false;
    root.add(body, net.mesh);
    let level = 2, n, u, inner, tris, time, carry = 0, peak = 0;
    const build = () => {
      n = LEVELS[level]; const S = 2 * n + 1, has = (i, j) => i >= 0 && j >= 0 && i < 2 * n && j < 2 * n && !(i >= n && j < n);
      u = new Float64Array(S * S); inner = []; tris = []; time = 0; peak = 0;
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
        if (has(i, j) && has(i - 1, j) && has(i, j - 1) && has(i - 1, j - 1)) inner.push(j * S + i);
        if (has(i, j)) for (const q of [[i, j, i + 1, j, i + 1, j + 1], [i, j, i + 1, j + 1, i, j + 1]]) tris.push({ q, a: [(rnd() - 0.5) * 46, 14 + rnd() * 34, (rnd() - 0.5) * 46], late: rnd() * 0.45, turn: (rnd() - 0.5) * 7 });
      }
    };
    // On this mesh, linear elements give each inner node the average of its four neighbors plus the load.
    const sweep = () => { const S = 2 * n + 1, h = 1 / n, w = 2 / (1 + Math.sin((Math.PI * h) / 2)); for (const k of inner) u[k] += w * ((u[k - 1] + u[k + 1] + u[k - S] + u[k + S] + h * h) / 4 - u[k]); peak = u.reduce((a, b) => Math.max(a, b), 0); };
    const c = new Float32Array(3), tone = new THREE.Color();
    const draw = () => {
      const S = 2 * n + 1;
      tris.forEach(({ q, a, late, turn: spin }, k) => {
        const e = Math.max(0, Math.min(1, (time - late) / 0.95)), s = 1 - (1 - e) ** 3, off = 1 - s, pts = [];
        const mx = (q[0] + q[2] + q[4]) / 3, my = (q[1] + q[3] + q[5]) / 3, cs = Math.cos(spin * off), sn = Math.sin(spin * off), keep = 0.8 + 0.2 * s;
        for (let v = 0; v < 3; v++) {
          const dx = (q[v * 2] - mx) * keep, dy = (q[v * 2 + 1] - my) * keep, value = u[q[v * 2 + 1] * S + q[v * 2]] / 0.1496;
          const x = mx + dx * cs - dy * sn * 0.3, y = my + dy * cs + dx * sn * 0.3;
          pts.push([(x / n - 1) * SIDE + a[0] * off, value * TALL - 8 + a[1] * off + dx * sn * (SIDE / n), (1 - y / n) * SIDE + a[2] * off]);
          fp.set(pts[v], k * 9 + v * 3);
          paint(c, 0, 0.02 + value * 0.8); fc.set([c[0] * 0.75, c[1] * 0.75, c[2] * 0.75], k * 9 + v * 3);
          tone.copy(SILVER).lerp(ORANGE, Math.max(0, value * 1.5 - 0.5));
          const bright = (0.4 + 0.45 * off + 0.3 * value) * (n > 15 ? 0.42 : n > 8 ? 0.7 : 1);
          net.light(k * 3 + v, 0, tone, bright); net.light(k * 3 + ((v + 2) % 3), 1, tone, bright);
        }
        for (let v = 0; v < 3; v++) net.place(k * 3 + v, pts[v], pts[(v + 1) % 3]);
      });
      fill.setDrawRange(0, tris.length * 3); net.mesh.geometry.setDrawRange(0, tris.length * 6);
      fill.attributes.position.needsUpdate = fill.attributes.color.needsUpdate = true; net.send();
      say(`${tris.length.toLocaleString("en")} triangles. Peak value ${peak.toFixed(4)}`);
    };
    build(); time = 3; for (let i = 0; i < 160; i++) sweep(); draw();
    return { radius: 82, tilt: 0.5, spin: 0.14, update(dt) {
      time += dt;
      if (time > 1.5) { carry = Math.min(6, carry + dt * (14 + n * 6)); for (; carry >= 1; carry--) sweep(); }
      if (time > (level === 3 ? 6.5 : 4.6)) { level = (level + 1) % LEVELS.length; build(); }
      draw();
    } };
  },
});

// Working models for the services.
Object.assign(builders, {
  // A small neural network answers one question after another. Its answer is compared with a
  // reference network; each result is kept as a bead on the ring: silver passed, orange failed.
  async network(root) {
    const sizes = [6, 10, 10, 5], rnd = dice(11), normal = () => rnd() + rnd() + rnd() - 1.5, GAP = 9.6, X0 = -21, RING = 15.5, BEADS = 16;
    const nodes = sizes.map((n, l) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + l * 0.4, q = 4 + n * 0.5; return [X0 + l * GAP, Math.sin(a) * q, Math.cos(a) * q]; }));
    const weights = sizes.slice(1).map((n, l) => Array.from({ length: n }, () => Array.from({ length: sizes[l] }, () => normal() * 1.7)));
    const reference = weights.map((w) => w.map((q) => q.map((v) => v + normal() * 0.62)));
    const run = (net, input) => net.reduce((all, w) => [...all, w.map((q) => Math.tanh(q.reduce((sum, v, i) => sum + v * all[all.length - 1][i], 0)))], [input]);
    const best = (a) => a.indexOf(Math.max(...a));
    const links = [];
    for (let l = 0; l < weights.length; l++) for (let j = 0; j < sizes[l + 1]; j++) for (let i = 0; i < sizes[l]; i++) links.push([l, i, j]);
    const web = strands(links.length + sizes[3]), glow = dots(nodes.flat().length + BEADS);
    links.forEach(([l, i, j], k) => web.place(k, nodes[l][i], nodes[l + 1][j]));
    nodes[3].forEach((p, j) => web.place(links.length + j, p, [RING, 0, 0]));
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(8.6, 0.16, 14, 90), new THREE.MeshBasicMaterial({ color: 0xf4ecd8 }));
    hoop.rotation.y = Math.PI / 2; hoop.position.x = RING;
    root.add(web.mesh, glow.mesh, hoop);
    caption(root, "model", -6, -12.6, 0); caption(root, "grader", RING, -12.6, 0);
    let front = 0, state, score = [];
    const ask = () => { const q = Array.from({ length: sizes[0] }, () => normal() * 1.6); state = run(weights, q); state.choice = best(state[3]); state.pass = state.choice === best(run(reference, q)[3]); };
    const trial = () => { if (score.length === BEADS) score = []; score.push(state.pass); ask(); front = 0; };
    ask();
    for (let i = 0; i < 9; i++) trial();
    front = 0.45;
    const draw = () => {
      const x = X0 - 4 + front * (RING - X0 + 9), near = (p) => Math.exp(-(((p - x) / 4.2) ** 2));
      links.forEach(([l, i, j], k) => {
        const power = Math.min(1, Math.abs(weights[l][j][i] * state[l][i]) * 0.75);
        web.light(k, 0, SILVER, 0.06 + 1.3 * power * near(nodes[l][0][0])); web.light(k, 1, SILVER, 0.06 + 1.3 * power * near(nodes[l + 1][0][0]));
      });
      const verdict = state.pass ? SILVER : ORANGE, late = Math.max(0, Math.min(1, (x - 8) / 6));
      nodes[3].forEach((p, j) => { const on = j === state.choice ? late : 0; web.light(links.length + j, 0, verdict, on); web.light(links.length + j, 1, verdict, on); });
      let k = 0;
      nodes.forEach((layer, l) => layer.forEach((p, i) => { const a = Math.abs(state[l][i]), n = near(p[0]), pick = l === 3 && i === state.choice ? late : 0; glow.set(k++, ...p, pick ? verdict : SILVER, 0.3 + 0.7 * Math.max(a * n, pick), 1.5 + 1.7 * a * n + 1.4 * pick); }));
      for (let i = 0; i < BEADS; i++) {
        const a = (i / BEADS) * Math.PI * 2, done = i < score.length, fresh = i === score.length - 1 ? Math.max(0, 1 - front * 4) : 0;
        glow.set(k++, RING, Math.cos(a) * 8.6, Math.sin(a) * 8.6, done ? (score[i] ? SILVER : ORANGE) : STEEL, done ? 1 : 0.35, (done ? 2.5 : 1.3) + fresh * 3);
      }
      web.send(); glow.send();
    };
    draw();
    return { radius: 60, tilt: 0.16, yaw: 0.64, sway: 0.18, update(dt) { front += dt * 0.55; if (front >= 1) trial(); draw(); } };
  },

  // Least squares, solved live: the surface moves toward noisy measurements one step at a time.
  // Each vertical line is the remaining error at one point: orange while large, silver when small.
  async fit(root) {
    const rnd = dice(5), N = 110, G = 24, M = 4, W = 34, TALL = 6.8, phi = (m, n, u, v) => Math.cos(m * Math.PI * u) * Math.cos(n * Math.PI * v);
    const modes = [];
    for (let m = 0; m < M; m++) for (let n = 0; n < M; n++) if (m + n < 5) modes.push([m, n, (m ? 0.5 : 1) * (n ? 0.5 : 1)]);
    const at = [];
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) at.push([x / (G - 1), y / (G - 1)]);
    const basis = at.map(([u, v]) => modes.map(([m, n]) => phi(m, n, u, v)));
    const edges = [];
    for (let i = 0; i < G * G; i++) { if (i % G) edges.push([i - 1, i]); if (i >= G) edges.push([i - G, i]); }
    const net = strands(edges.length), gaps = strands(N), points = dots(N), coef = new Float64Array(modes.length), z = new Float32Array(G * G);
    const body = new THREE.PlaneGeometry(W, W, G - 1, G - 1).rotateX(-Math.PI / 2);
    const skin = new THREE.Mesh(body, new THREE.MeshBasicMaterial({ color: 0x0a211c, transparent: true, opacity: 0.72, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));
    skin.renderOrder = -1;
    root.add(skin, net.mesh, gaps.mesh, points.mesh);
    let data, time;
    const measure = () => {
      const truth = modes.map(([m, n]) => (m + n ? ((rnd() - 0.5) * 2.5) / (0.55 + 0.45 * (m + n)) : 0));
      data = Array.from({ length: N }, () => { const u = rnd(), v = rnd(), b = modes.map(([m, n]) => phi(m, n, u, v)); return { u, v, b, h: b.reduce((q, k, i) => q + k * truth[i], 0) + (rnd() - 0.5) * 0.16 }; });
      time = 0;
    };
    const solve = () => {
      const step = new Float64Array(modes.length);
      for (const d of data) { const miss = d.h - d.b.reduce((q, k, i) => q + k * coef[i], 0); d.miss = miss; d.b.forEach((k, i) => { step[i] += (k * miss) / modes[i][2]; }); }
      step.forEach((g, i) => { coef[i] += (g / N) * 0.028; });
    };
    const draw = () => {
      const p = body.attributes.position.array;
      basis.forEach((b, i) => { z[i] = b.reduce((q, k, j) => q + k * coef[j], 0) * TALL; p[i * 3] = (at[i][0] - 0.5) * W; p[i * 3 + 1] = z[i]; p[i * 3 + 2] = (at[i][1] - 0.5) * W; });
      body.attributes.position.needsUpdate = true;
      edges.forEach(([a, b], k) => {
        net.place(k, [p[a * 3], z[a], p[a * 3 + 2]], [p[b * 3], z[b], p[b * 3 + 2]]);
        net.light(k, 0, SILVER, 0.3 + Math.max(0, z[a]) * 0.05); net.light(k, 1, SILVER, 0.3 + Math.max(0, z[b]) * 0.05);
      });
      const shown = Math.min(1, time * 1.6);
      data.forEach((d, i) => {
        const x = (d.u - 0.5) * W, q = (d.v - 0.5) * W, y = d.h * TALL, off = Math.min(1, Math.abs(d.miss) * 2.6), c = off > 0.3 ? ORANGE : SILVER;
        gaps.place(i, [x, y, q], [x, y - d.miss * TALL, q]);
        gaps.light(i, 0, c, shown * (0.25 + off)); gaps.light(i, 1, c, shown * (0.25 + off));
        points.set(i, x, y, q, c, shown, 1.15 + 0.5 * off);
      });
      net.send(); gaps.send(); points.send();
    };
    measure();
    for (let i = 0; i < 26; i++) solve();
    time = 1; draw();
    let carry = 0;
    return { radius: 62, tilt: 0.46, spin: 0.16, update(dt) { time += dt; carry = Math.min(4, carry + dt * 60); for (; carry >= 1; carry--) if (time > 0.7) solve(); if (time > 7) { measure(); solve(); } draw(); } };
  },

  // One request at a time goes from the browser to the API and the database. The answer comes
  // back along the lower path and fills in the next row of the page.
  async web(root) {
    const wire = (list, c, k) => { const w = strands(list.length); list.forEach(([a, b], i) => { w.place(i, a, b); w.light(i, 0, c, k); w.light(i, 1, c, k); }); w.send(); return w.mesh; };
    const box = (x, y, w, h) => [[[x, y, 0], [x + w, y, 0]], [[x + w, y, 0], [x + w, y + h, 0]], [[x + w, y + h, 0], [x, y + h, 0]], [[x, y + h, 0], [x, y, 0]]];
    const page = new THREE.Group(), ROWS = 5, rows = [], bars = [];
    page.position.set(-17, 1, 0); page.rotation.y = 0.5;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(20, 16), new THREE.MeshBasicMaterial({ color: 0x133229, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
    back.position.z = -0.1;
    page.add(back, wire([...box(-10, -8, 20, 16), [[-10, 5.6, 0], [10, 5.6, 0]], [[-5, -8, 0], [-5, 5.6, 0]]], SILVER, 0.75));
    const slab = (x, y, w, h, c = 0xeee6d2, o = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide })); m.position.set(x, y, 0.05); page.add(m); return m; };
    for (let i = 0; i < 3; i++) slab(-9 + i * 1.3, 6.8, 0.75, 0.75, i ? 0x7b838e : 0xffc533);
    slab(3, 6.8, 12, 1, 0x3b4148);
    for (let i = 0; i < 4; i++) slab(-7.5, 4.2 - i * 1.9, 3.4, 0.8, 0x4b7768);
    for (let i = 0; i < ROWS; i++) { slab(2.5, 4 - i * 1.5, 13.4, 0.95, 0x24493e); rows.push(slab(2.5, 4 - i * 1.5, 13.4, 0.95, 0xeee6d2, 0)); bars.push(slab(-2.7 + i * 2.6, -7.4, 1.7, 1, 0xffc533)); }
    root.add(page);

    const hub = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(3.1, 1)), new THREE.LineBasicMaterial({ color: 0xeee6d2 })), hoop = new THREE.Mesh(new THREE.TorusGeometry(4.7, 0.12, 12, 70), new THREE.MeshBasicMaterial({ color: 0xf4ecd8 }));
    hub.position.set(4, 1, 0); hoop.position.copy(hub.position);
    root.add(hub, hoop);

    const disks = [0, 1, 2].map((i) => {
      const g = new THREE.Group(), y = 5.6 - i * 4.6, edge = new THREE.MeshBasicMaterial({ color: 0x8a929d });
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(4.7, 4.7, 3.4, 48), new THREE.MeshBasicMaterial({ color: 0x133229 })));
      for (const h of [1.7, -1.7]) { const t = new THREE.Mesh(new THREE.TorusGeometry(4.7, 0.11, 10, 64), edge); t.rotation.x = Math.PI / 2; t.position.y = h; g.add(t); }
      g.position.set(21, y, 0); root.add(g);
      return edge;
    });
    caption(root, "browser", -17, -10.5, 0); caption(root, "API", 4, -10.5, 0); caption(root, "database", 21, -10.5, 0);

    const P = (x, y, z) => new THREE.Vector3(x, y, z), arc = (a, b, lift) => new THREE.QuadraticBezierCurve3(a, a.clone().add(b).multiplyScalar(0.5).add(P(0, lift, 3)), b);
    const legs = [arc(P(-8.5, 3, 4), P(0, 2.4, 0), 5), arc(P(8, 2.4, 0), P(16.4, 2.4, 0), 5), arc(P(16.4, -0.6, 0), P(8, -0.6, 0), -5), arc(P(0, -0.6, 0), P(-8.5, -1.5, 4), -5)];
    root.add(wire(legs.flatMap((l) => { const q = l.getPoints(26).map((v) => v.toArray()); return q.slice(1).map((v, i) => [q[i], v]); }), STEEL, 0.9));
    const TRAIL = 22, comet = dots(TRAIL), v = new THREE.Vector3(), rnd = dice(3);
    root.add(comet.mesh);
    let k = 0.9, filled = 2, wait = 0, t = 0, level = bars.map(() => 1 + rnd() * 3.2), aim = [...level];
    const draw = () => {
      for (let i = 0; i < TRAIL; i++) {
        const q = k - i * 0.022, on = q >= 0 && q < 4;
        if (on) legs[q | 0].getPoint(q % 1, v);
        comet.set(i, v.x, v.y, v.z, q < 2 ? ORANGE : SILVER, on ? (1 - i / TRAIL) ** 1.6 : 0, on ? 2.6 * (1 - i / TRAIL) + 0.5 : 0);
      }
      comet.send();
      const atApi = Math.max(0, 1 - Math.abs(k - 1) * 3, 1 - Math.abs(k - 3) * 3), atData = Math.max(0, 1 - Math.abs(k - 2) * 2.6);
      hub.rotation.set(t * 0.5, t * 0.8, 0); hub.scale.setScalar(1 + atApi * 0.16);
      hoop.rotation.y = t * 0.7;
      disks.forEach((m, i) => m.color.copy(STEEL).lerp(ORANGE, i === filled % 3 ? atData : 0).multiplyScalar(1 + 0.4));
      rows.forEach((m, i) => { m.material.opacity += ((i < filled ? 0.92 : 0) - m.material.opacity) * 0.14; });
      bars.forEach((m, i) => { level[i] += (aim[i] - level[i]) * 0.1; m.scale.y = level[i]; m.position.y = -7.7 + level[i] / 2; });
    };
    draw();
    return { radius: 69, tilt: 0.16, yaw: 0.04, sway: 0.24, update(dt) {
      t += dt;
      if (wait > 0) { wait -= dt; if (wait <= 0) { k = 0; if (filled >= ROWS) filled = 0; } }
      else if ((k += dt * 1.25) >= 4) { k = 4.6; filled++; aim = aim.map(() => 1 + rnd() * 3.2); wait = 0.5; }
      draw();
    } };
  },
});

// Small models for the four rules of the grader.
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function hoop(root, radius, x, color = 0xf4ecd8) { const m = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.17, 12, 80), new THREE.MeshBasicMaterial({ color })); m.rotation.y = Math.PI / 2; m.position.x = x; root.add(m); return m; }
Object.assign(builders, {
  // The real result of the "Shortcut" example, filled in test by test.
  async tests(root) {
    const { COLS, ROWS, TOTAL, PER_FAMILY } = Grader, result = Grader.grade(Grader.PRESETS[0].step), all = dots(TOTAL);
    root.add(all.mesh);
    let t = 5.5;
    const draw = () => {
      const front = (t % 9) / 6.4 * COLS;
      for (let i = 0; i < TOTAL; i++) {
        const c = i % COLS, q = (i / COLS) | 0, past = front - c - q * 0.12, done = past > 0, hit = done ? Math.max(0, 1 - past / 2.4) : 0, fail = !(result.ratio[i] <= 1);
        all.set(i, (c - COLS / 2 + Math.floor(c / PER_FAMILY) * 0.9 - 1.8) * 1.05, hit * 3.4, (q - ROWS / 2) * 1.05, done ? (fail ? ORANGE : SILVER) : STEEL, done ? 0.75 + hit * 0.5 : 0.35, done ? 1 + hit * 1.2 : 0.6);
      }
      all.send();
    };
    draw();
    return { radius: 60, tilt: 0.75, yaw: -0.3, sway: 0.3, update(dt) { t += dt; draw(); } };
  },
  // Shots at the ring: inside passes, outside fails.
  async ring(root) {
    const N = 9, TAIL = 26, path = strands(N * TAIL), heads = dots(N), rnd = dice(4);
    root.add(path.mesh, heads.mesh); hoop(root, 6.4, 6);
    const shots = Array.from({ length: N }, (_, i) => ({ t: i / N }));
    const aim = (q) => { const a = rnd() * Math.PI * 2, miss = rnd() < 0.45; q.miss = miss; q.r = miss ? 8.4 + rnd() * 5 : rnd() * 5; q.y = Math.sin(a); q.z = Math.cos(a); };
    shots.forEach(aim);
    const at = (q, s) => { const k = smooth(0, 0.68, s), r = q.r * (k + (q.miss ? 1.1 * Math.max(0, s - 0.66) : 0)); return [-24 + s * 46, q.y * r, q.z * r]; };
    const draw = () => {
      shots.forEach((q, i) => {
        const c = q.miss && q.t > 0.62 ? ORANGE : SILVER, on = smooth(0, 0.06, q.t) * smooth(1, 0.86, q.t);
        for (let k = 0; k < TAIL; k++) { const a = Math.max(0, q.t - k * 0.015), b = Math.max(0, q.t - (k + 1) * 0.015); path.place(i * TAIL + k, at(q, a), at(q, b)); path.light(i * TAIL + k, 0, c, on * (1 - k / TAIL)); path.light(i * TAIL + k, 1, c, on * (1 - (k + 1) / TAIL)); }
        heads.set(i, ...at(q, q.t), c, on, 2.2);
      });
      path.send(); heads.send();
    };
    draw();
    return { radius: 60, tilt: 0.18, yaw: 0.62, sway: 0.2, update(dt) { shots.forEach((q) => { q.t += dt * 0.34; if (q.t >= 1) { q.t -= 1; aim(q); } }); draw(); } };
  },
  // Two different methods take different routes and both land inside the ring.
  async fair(root) {
    const N = 120, way = strands(N * 2), heads = dots(14);
    root.add(way.mesh, heads.mesh); hoop(root, 6, 14);
    const at = (m, s) => { const k = Math.sin(Math.PI * Math.min(1, s * 1.15)), w = s * (m ? 5 : 4); return [-22 + s * 40, (m ? 1 : -1) * (9 * k + 1.6) + Math.sin(w * 1.6) * k * 1.4, Math.cos(w) * k * (m ? 7 : 4)]; };
    for (const m of [0, 1]) for (let i = 0; i < N; i++) way.place(m * N + i, at(m, i / N), at(m, (i + 1) / N));
    caption(root, "RK4", -7, -14.5, 0, 1.5); caption(root, "3/8 rule", -7, 15.5, 0, 1.5);
    let t = 0.5;
    const draw = () => {
      for (const m of [0, 1]) for (let i = 0; i < N; i++) for (const e of [0, 1]) { const s = (i + e) / N, p = (((s - t * 0.32 + m * 0.5) % 1) + 1) % 1; way.light(m * N + i, e, SILVER, 0.28 + 0.9 * p ** 8); }
      for (let i = 0; i < 14; i++) { const m = i % 2, s = (t * 0.32 + m * 0.5 - (i >> 1) * 0.012 + 1) % 1; heads.set(i, ...at(m, s), SILVER, 1 - (i >> 1) / 8, 2.6 - (i >> 1) * 0.28); }
      way.send(); heads.send();
    };
    draw();
    return { radius: 62, tilt: 0.12, yaw: 0.42, sway: 0.24, update(dt) { t += dt; draw(); } };
  },
  // Code that never finishes circles inside its own box until the two-second timer stops it.
  async sandbox(root) {
    const wall = (w) => { const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, w, w)); const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xeee6d2, transparent: true })); root.add(m); return m; };
    const box = wall(21), N = 70, trail = strands(N), head = dots(1), CLOCK = 80, clock = strands(CLOCK);
    root.add(trail.mesh, head.mesh, clock.mesh);
    for (let i = 0; i < CLOCK; i++) { const p = (k) => { const a = Math.PI / 2 - (k / CLOCK) * Math.PI * 2; return [Math.cos(a) * 17.5, Math.sin(a) * 17.5, 0]; }; clock.place(i, p(i), p(i + 0.8)); }
    let t = 1.2;
    const at = (s) => [Math.sin(s * 2.1) * 7.6, Math.sin(s * 3.3 + 1) * 7.6, Math.cos(s * 2.7) * 7.6];
    const draw = () => {
      const s = t % 3.4, run = Math.min(1, s / 2), over = s > 2, fade = over ? Math.max(0, 1 - (s - 2) * 2.2) : smooth(0, 0.2, s), c = over ? ORANGE : SILVER;
      for (let i = 0; i < N; i++) { const a = t < 0 ? 0 : s < 2 ? s : 2, u = Math.max(0, a - i * 0.016), v = Math.max(0, a - (i + 1) * 0.016), burst = over ? 1 + (s - 2) * 1.5 : 1; trail.place(i, at(u * 2.2).map((q) => q * burst), at(v * 2.2).map((q) => q * burst)); trail.light(i, 0, c, fade * (1 - i / N) * 1.2); trail.light(i, 1, c, fade * (1 - (i + 1) / N) * 1.2); }
      head.set(0, ...at(Math.min(s, 2) * 2.2), c, fade, 2.6);
      for (let i = 0; i < CLOCK; i++) { const lit = i / CLOCK < run; for (const e of [0, 1]) clock.light(i, e, lit ? ORANGE : STEEL, lit ? (over ? fade + 0.2 : 1) : 0.45); }
      box.material.color.copy(over ? ORANGE : SILVER); box.material.opacity = 0.85;
      trail.send(); head.send(); clock.send();
    };
    draw();
    return { radius: 66, tilt: 0.3, yaw: 0.35, sway: 0.35, update(dt) { t += dt; draw(); } };
  },
});

// Models with a front swing from side to side; the others keep turning.
const turn = (view, time) => (view.sway ? view.yaw + Math.sin(time * 0.45) * view.sway : -0.6 + time * (view.spin || 0.3));

// Small models, drawn by one shared renderer to keep the number of 3D views low.
function models() {
  const groups = new Map();
  for (const c of document.querySelectorAll("canvas[data-model]")) { const g = c.closest("section"); groups.set(g, [...(groups.get(g) || []), c]); }
  if (!groups.size) return;
  let shared = null;
  const camera = new THREE.PerspectiveCamera(34, 1, 1, 300), ratio = Math.min(devicePixelRatio, 1.5);
  groups.forEach((views, section) => {
    let on = false, last = 0, items = null, queued = false;
    const draw = (dt) => {
      const w = Math.round(views[0].clientWidth), h = Math.round(views[0].clientHeight), source = shared.domElement;
      if (!w || !h) return;
      shared.setPixelRatio(ratio); shared.setSize(w, h, false);
      for (const it of items) {
        it.time += dt;
        if (dt) it.view.update(dt);
        const yaw = turn(it.view, it.time), t = it.view.tilt, far = it.view.radius * Math.max(1, 1.36 / (w / h));
        camera.aspect = w / h; camera.updateProjectionMatrix();
        camera.position.set(Math.sin(yaw) * Math.cos(t) * far, Math.sin(t) * far, Math.cos(yaw) * Math.cos(t) * far);
        camera.lookAt(0, 0, 0);
        shared.render(it.scene, camera);
        if (it.canvas.width !== source.width || it.canvas.height !== source.height) { it.canvas.width = source.width; it.canvas.height = source.height; }
        it.pen.drawImage(source, 0, 0);
        it.canvas.classList.add("ready");
      }
    };
    const wake = () => { if (on && !queued) { queued = true; requestAnimationFrame(loop); } };
    async function loop(now) {
      if (!items) {
        shared = shared || makeRenderer(document.createElement("canvas"));
        items = Promise.all(views.map(async (canvas) => {
          const scene = new THREE.Scene(), root = new THREE.Group();
          lights(scene); scene.add(root);
          return { canvas, scene, time: 0, pen: canvas.getContext("2d"), view: await builders[canvas.dataset.model](root, () => {}) };
        }));
      }
      items = await items;
      queued = false;
      draw(paused ? 0 : Math.min(0.05, (now - last) / 1000));
      last = now;
      if (!paused) wake();
    }
    new IntersectionObserver((es) => { on = es[es.length - 1].isIntersecting; wake(); }, { rootMargin: "120px" }).observe(views[0].parentElement.parentElement);
    addEventListener("scenes:wake", wake);
  });
}

const kit = () => ({ THREE, dots, strands, SILVER, ORANGE, STEEL, smooth });

// "How AI works": one stage, nine topics. Topics advance on their own until the visitor picks one.
function learn(canvas) {
  const box = document.getElementById("ai"), tabs = [...box.querySelectorAll("[role=tab]")], panels = [...box.querySelectorAll("[role=tabpanel]")];
  const readout = box.querySelector(".stage .readout"), scenes = aiScenes(kit()), TIME = 14;
  const renderer = makeRenderer(canvas, false), camera = new THREE.PerspectiveCamera(34, 1, 1, 400), scene = new THREE.Scene();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const say = (words) => { if (readout.textContent !== words) readout.textContent = words; };
  let at = -1, root = null, view = null, yaw = 0, tilt = 0, clock = 0, age = 0, drag = null, idle = 0, own = false, fit = 1, go = null;
  function show(i, chosen) {
    if (chosen) own = true;
    if (i === at) return;
    if (root) {
      if (view.dispose) view.dispose();
      root.traverse((o) => { if (o.geometry && !o.isSprite) { o.geometry.dispose(); if (o.material) o.material.dispose(); } });
      scene.remove(root);
    }
    at = i; root = new THREE.Group(); scene.add(root); say("");
    view = scenes[tabs[i].dataset.topic](root, say);
    tilt = view.tilt; yaw = clock = age = 0;
    tabs.forEach((t, k) => { t.setAttribute("aria-selected", String(k === i)); t.tabIndex = k === i ? 0 : -1; t.style.setProperty("--done", 0); });
    panels.forEach((p, k) => { p.hidden = k !== i; });
    canvas.setAttribute("aria-label", `3D animation: ${tabs[i].dataset.name}`);
    if (go) go.wake();
  }
  go = run(canvas, renderer, scene, camera, (dt) => {
    if (!view) return;
    age += dt; clock += dt;
    if (!drag) idle += dt;
    if (dt) view.update(dt);
    const base = view.sway ? view.yaw + Math.sin(clock * 0.4) * view.sway : clock * (view.spin || 0.2) - 0.5;
    if (idle > 2 && dt) { yaw *= Math.exp(-dt); tilt += (view.tilt - tilt) * (1 - Math.exp(-dt)); }
    const a = base + yaw, r = view.radius * fit * (1 + (paused ? 0 : 0.35 * Math.exp(-age * 3.2)));
    camera.position.set(Math.sin(a) * Math.cos(tilt) * r, Math.sin(tilt) * r, Math.cos(a) * Math.cos(tilt) * r);
    camera.lookAt(0, 0, 0);
    if (!own && dt) { tabs[at].style.setProperty("--done", Math.min(1, age / TIME)); if (age > TIME) show((at + 1) % tabs.length); }
  }, (aspect) => { fit = Math.max(1, 1.42 / aspect); });
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => show(i, true));
    t.addEventListener("keydown", (e) => {
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      const k = (i + d + tabs.length) % tabs.length;
      show(k, true); tabs[k].focus();
    });
  });
  canvas.addEventListener("pointerdown", (e) => { drag = [e.clientX, e.clientY]; own = true; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    yaw -= (e.clientX - drag[0]) * 0.007;
    tilt = Math.max(-0.2, Math.min(1.4, tilt + (e.clientY - drag[1]) * 0.005));
    drag = [e.clientX, e.clientY]; idle = 0; go.wake();
  });
  for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, () => { drag = null; idle = 0; });
  const fromHash = () => {
    const i = tabs.findIndex((t) => location.hash === "#ai-" + t.dataset.topic);
    if (i >= 0) {
      show(i, true);
      const go = () => box.querySelector(".lesson").scrollIntoView({ behavior: "instant" });
      go();
      if (document.readyState !== "complete") addEventListener("load", go, { once: true }); // images above may still change the height
    }
    return i >= 0;
  };
  addEventListener("hashchange", fromHash);
  box.classList.add("live");
  if (!fromHash()) show(0);
}

function credentials(canvas) {
  const scene = new THREE.Scene(), root = new THREE.Group(), readout = canvas.parentElement.querySelector(".readout");
  scene.add(root);
  const view = aiScenes(kit()).credentials(root, (w) => { if (readout.textContent !== w) readout.textContent = w; }, document.getElementById("education"));
  const renderer = makeRenderer(canvas, false), camera = new THREE.PerspectiveCamera(34, 1, 1, 400);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  let clock = 0, fit = 1;
  const go = run(canvas, renderer, scene, camera, (dt) => {
    clock += dt;
    if (dt) view.update(dt);
    const a = Math.sin(clock * 0.4) * view.sway, r = view.radius * fit;
    camera.position.set(Math.sin(a) * Math.cos(view.tilt) * r, Math.sin(view.tilt) * r, Math.cos(a) * Math.cos(view.tilt) * r);
    camera.lookAt(0, 0, 0);
  }, (aspect) => { fit = Math.max(1, 1.3 / aspect); });
  return () => { view.dispose(); go.dispose(); };
}

function makeRenderer(canvas, antialias = true) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setClearColor(0x0a211c);
  return renderer;
}

// Draws only while the canvas is on screen. Returns wake() to draw again and dispose() to free the GPU.
function run(canvas, renderer, scene, camera, frame, onResize) {
  let last = 0, visible = false, queued = false, dead = false;
  const off = new AbortController();
  // Sharpness steps down if the device cannot keep up, and goes back if that did not help.
  const full = renderer.getPixelRatio();
  let sharp = full, spent = 0, frames = 0, before = 0, settled = false;
  function pace(dt) {
    if (settled || dt > 0.045) return;
    frames++; spent += dt;
    if (frames < 50) return;
    const mean = spent / frames;
    frames = spent = 0;
    let want = sharp;
    if (before && mean > before * 0.9) { want = Math.min(full, sharp / 0.8); settled = true; }
    else if (mean > 0.0205 && sharp > 0.75) { before = mean; want = sharp * 0.8; }
    else settled = mean <= 0.0205 && !!before;
    if (want !== sharp) { sharp = want; renderer.setPixelRatio(sharp); renderer.setSize(canvas.clientWidth, canvas.clientHeight, false); }
  }
  const wake = () => { if (!queued && visible && !dead) { queued = true; requestAnimationFrame(tick); } };
  function tick(now) {
    queued = false;
    if (dead) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused) pace(dt);
    frame(paused ? 0 : dt);
    renderer.render(scene, camera);
    canvas.classList.add("ready");
    if (!paused) wake();
  }
  const size = new ResizeObserver(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    if (onResize) onResize(camera.aspect, w, h);
    camera.updateProjectionMatrix();
    wake();
  });
  size.observe(canvas);
  const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); }, { rootMargin: "60px" });
  seen.observe(canvas);
  addEventListener("scenes:wake", wake, { signal: off.signal });
  function dispose() {
    dead = true;
    off.abort(); size.disconnect(); seen.disconnect();
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
    });
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return { wake, dispose, signal: off.signal };
}

// Browsers allow only a few 3D views at once, so a scene is built when it comes near the
// screen and removed when it is far away.
function lazy(selector, make) {
  const near = new IntersectionObserver((entries) => entries.forEach((e) => {
    const c = e.target;
    if (!e.isIntersecting || c.live) return;
    c.live = true;
    far.observe(c);
    Promise.resolve().then(() => make(c)).then((free) => { c.free = free; if (c.late) swap(c); })
      .catch((err) => { console.warn("3D scene unavailable", err); near.unobserve(c); far.unobserve(c); const box = c.closest("[data-fallback]"); if (box) box.classList.add("no-3d"); c.remove(); });
  }), { rootMargin: "350px" });
  const far = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting || !e.target.live) return;
    if (e.target.free) swap(e.target); else e.target.late = true;
  }), { rootMargin: "1000px" });
  function swap(c) {
    near.unobserve(c); far.unobserve(c);
    c.free();
    const fresh = c.cloneNode(false); // a canvas cannot be reused once its context is released
    fresh.classList.remove("ready");
    c.replaceWith(fresh);
    near.observe(fresh);
  }
  document.querySelectorAll(selector).forEach((c) => near.observe(c));
}

async function project(canvas) {
  const scene = new THREE.Scene(), root = new THREE.Group();
  const readout = Object.assign(document.createElement("p"), { className: "readout" });
  readout.setAttribute("aria-hidden", "true");
  const view = await builders[canvas.dataset.scene](root, (words) => { if (readout.textContent !== words) readout.textContent = words; });
  if (readout.textContent) canvas.after(readout);
  const renderer = makeRenderer(canvas, false);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.4));
  renderer.setClearColor(0x0e2a24);
  lights(scene);
  scene.add(root);
  const camera = new THREE.PerspectiveCamera(38, 1, 1, 400);
  let yaw = view.sway ? view.yaw : -0.55, tilt = view.tilt, radius = view.radius, drag = null, way = 1;
  const { wake, dispose } = run(canvas, renderer, scene, camera, (dt) => {
    if (!drag) {
      if (view.sway && Math.abs(yaw - view.yaw) > view.sway) way = yaw > view.yaw ? -1 : 1;
      yaw += dt * (view.sway ? 0.09 : 0.14) * way;
    }
    if (view.update && dt) view.update(dt);
    camera.position.set(Math.sin(yaw) * Math.cos(tilt) * radius, Math.sin(tilt) * radius, Math.cos(yaw) * Math.cos(tilt) * radius);
    camera.lookAt(0, 0, 0);
  }, (aspect) => { radius = view.radius * Math.max(1, 1.45 / aspect); });
  canvas.addEventListener("pointerdown", (e) => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    yaw -= (e.clientX - drag[0]) * 0.008;
    tilt = Math.max(0.05, Math.min(1.45, tilt + (e.clientY - drag[1]) * 0.006));
    drag = [e.clientX, e.clientY];
    wake();
  });
  for (const t of ["pointerup", "pointercancel"]) canvas.addEventListener(t, () => { drag = null; });
  return () => { readout.remove(); if (view.dispose) view.dispose(); dispose(); };
}

// The grader as light. Each of the 960 threads is one test. It leaves the submitted code and flies
// to the tolerance ring: inside the ring it passed, outside it failed. How far a failed thread
// bends away is its error on a log scale. The five sectors are the five families of problems.
const FLOW = `
  attribute float aTheta, aShell, aSeed, aFrom, aTo;
  uniform float uTime, uFront, uSpin, uWide;
  varying float vFail, vS;
  vec3 path(float s) {
    float miss = mix(aFrom, aTo, smoothstep(0.0, 0.16, uFront - s));
    float r = mix(mix(0.5, 5.2, uWide), 8.5, smoothstep(0.0, 0.3, s));
    r = mix(r, 3.6, smoothstep(0.28, 0.6, s));
    r = mix(r, 2.2, smoothstep(0.62, 1.0, s)) * (0.25 + 0.75 * aShell);
    float bend = miss * pow(smoothstep(0.2, 1.0, s), 1.6);
    r += bend * 31.0;
    float a = aTheta + s * 1.15 + uSpin + bend * 0.5 * sin(aSeed * 40.0 + uTime * 0.6);
    r += 0.22 * sin(s * 22.0 + aSeed * 60.0 + uTime * 1.4) * smoothstep(0.0, 0.2, s);
    vFail = step(0.001, miss) * smoothstep(0.24, 0.55, s);
    vS = s;
    return vec3(s * 66.0 - 41.0 - bend * bend * 13.0, sin(a) * r * mix(1.0, 0.36, uWide * (1.0 - smoothstep(0.0, 0.22, s))), cos(a) * r);
  }
  uniform float uCut, uGlow;
  float shown(float s) { return uGlow * mix(1.0, smoothstep(0.0, 0.3, s) * 0.72, uWide) * smoothstep(0.0, 0.03, s) * smoothstep(1.0, 0.86, s) * smoothstep(uCut + 0.03, uCut - 0.03, s); }`;
const TINT = `
  varying float vFail, vS;
  vec3 tint(float heat) {
    vec3 calm = mix(vec3(0.50, 0.55, 0.62), vec3(0.96, 0.97, 1.0), heat);
    vec3 fail = mix(vec3(1.0, 0.70, 0.10), vec3(1.0, 0.92, 0.62), heat);
    return mix(calm, fail, vFail);
  }`;
const RING_X = 0.6 * 66 - 41, RING_R = 4.4;
function beam(canvas, view) {
  const { ROWS, COLS, PER_FAMILY, FAMILIES, TOTAL } = Grader, SEG = 56, SPARKS = 3;
  const scene = new THREE.Scene(), root = new THREE.Group();
  lights(scene);
  scene.add(root);
  const theta = new Float32Array(TOTAL), shell = new Float32Array(TOTAL), seed = new Float32Array(TOTAL);
  const sector = (Math.PI * 2) / FAMILIES.length;
  for (let i = 0; i < TOTAL; i++) {
    const c = i % COLS, row = (i / COLS) | 0, g = Math.floor(c / PER_FAMILY);
    seed[i] = (i * 0.61803) % 1;
    theta[i] = g * sector + ((c % PER_FAMILY) + 0.5 + (seed[i] - 0.5) * 0.9) / PER_FAMILY * sector * 0.82;
    shell[i] = 1 - row / (ROWS - 1);
  }
  const uniforms = { uTime: { value: 0 }, uFront: { value: 2 }, uSpin: { value: 0 }, uCut: { value: 1.1 }, uGlow: { value: 1 }, uSize: { value: 3 }, uWide: { value: 0 } };
  const spread = (per, geo) => {
    const fill = (src) => { const a = new Float32Array(TOTAL * per); for (let i = 0; i < TOTAL; i++) a.fill(src[i], i * per, (i + 1) * per); return a; };
    for (const [k, v] of [["aTheta", theta], ["aShell", shell], ["aSeed", seed]]) geo.setAttribute(k, new THREE.BufferAttribute(fill(v), 1));
    for (const k of ["aFrom", "aTo"]) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(TOTAL * per), 1));
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(TOTAL * per * 3), 3));
    return geo;
  };
  const glow = { uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

  const threads = spread(SEG + 1, new THREE.BufferGeometry()), at = new Float32Array(TOTAL * (SEG + 1)), index = [];
  for (let i = 0; i < TOTAL; i++) for (let k = 0; k <= SEG; k++) {
    const v = i * (SEG + 1) + k;
    at[v] = k / SEG;
    if (k) index.push(v - 1, v);
  }
  threads.setAttribute("aS", new THREE.BufferAttribute(at, 1));
  threads.setIndex(index);
  const lines = new THREE.LineSegments(threads, new THREE.ShaderMaterial({ ...glow,
    vertexShader: `attribute float aS; varying float vLight; ${FLOW}
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(path(aS), 1.0);
        float pulse = pow(fract(aS - uTime * 0.2 + aSeed), 9.0);
        vLight = shown(aS) * (0.19 + 0.75 * pulse);
      }`,
    fragmentShader: `varying float vLight; ${TINT} void main() { gl_FragColor = vec4(tint(vLight), vLight); }`,
  }));

  // Sparks ride along the threads.
  const sparks = spread(SPARKS, new THREE.BufferGeometry()), lag = new Float32Array(TOTAL * SPARKS).map((_, i) => (i % SPARKS) / SPARKS);
  sparks.setAttribute("aLag", new THREE.BufferAttribute(lag, 1));
  const points = new THREE.Points(sparks, new THREE.ShaderMaterial({ ...glow,
    vertexShader: `attribute float aLag; uniform float uSize; varying float vLight; ${FLOW}
      void main() {
        float s = fract(uTime * 0.2 - aSeed + aLag);
        vec4 p = modelViewMatrix * vec4(path(s), 1.0);
        gl_Position = projectionMatrix * p;
        gl_PointSize = uSize * (0.6 + 0.9 * fract(aSeed * 7.0)) * 70.0 / -p.z;
        vLight = shown(s);
      }`,
    fragmentShader: `varying float vLight; ${TINT} void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(tint(0.75), vLight * smoothstep(0.5, 0.05, d) * 0.85); }`,
  }));
  lines.frustumCulled = points.frustumCulled = false;
  root.add(lines, points);

  // The tolerance ring and the submitted code.
  const ring = new THREE.Mesh(new THREE.TorusGeometry(RING_R, 0.13, 16, 120), new THREE.MeshBasicMaterial({ color: 0xf4ecd8 }));
  const halo = new THREE.Mesh(new THREE.TorusGeometry(RING_R, 0.5, 12, 120), new THREE.MeshBasicMaterial({ color: 0xf4ecd8, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring.rotation.y = halo.rotation.y = Math.PI / 2;
  ring.position.x = halo.position.x = RING_X;
  const core = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(2.1, 1)), new THREE.LineBasicMaterial({ color: 0xddd5c0 }));
  core.position.x = -41;
  root.add(ring, halo, core);

  const names = FAMILIES.map((f) => { const t = tag(f.name); root.add(t); return t; });
  const failing = new Float32Array(FAMILIES.length), nameR = new Float32Array(FAMILIES.length).fill(12.5);

  let held = false, empty = false, clock = 0, wide = 1, high = 1;
  const from = [threads, sparks].map((g) => g.attributes.aFrom), to = [threads, sparks].map((g) => g.attributes.aTo), per = [SEG + 1, SPARKS];
  function load(miss) {
    to.forEach((b, k) => {
      from[k].array.set(b.array);
      for (let i = 0; i < TOTAL; i++) b.array.fill(miss[i], i * per[k], (i + 1) * per[k]);
      from[k].needsUpdate = b.needsUpdate = true;
    });
  }
  const renderer = makeRenderer(canvas, !!view.model);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.3));
  renderer.setClearColor(view.background);
  // In the opening, the threads come out of the visor of the model under test.
  let model = null, shown = 0, latest = null, enter = 0, offset = null;
  const covered = () => document.documentElement.classList.contains("intro");
  // Skipped on very small devices and when the visitor asked to save data; the threads still run.
  const light = (navigator.deviceMemory || 8) <= 2 || (navigator.connection && navigator.connection.saveData);
  if (view.model && !light) import("./android.js?v=20").then(({ android }) => android(renderer, { cols: COLS, rows: ROWS })).then((m) => {
    m.bust.scale.setScalar(10.4); m.bust.rotation.y = Math.PI / 2; m.bust.position.set(-51, -1.1, 0);
    const c = document.createElement("canvas"), g = c.getContext("2d"), light = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    c.width = c.height = 256; light.addColorStop(0, "rgba(255,90,30,0.5)"); light.addColorStop(0.45, "rgba(255,80,25,0.14)"); light.addColorStop(1, "rgba(255,80,25,0)");
    g.fillStyle = light; g.fillRect(0, 0, 256, 256);
    const back = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    back.scale.setScalar(100); back.position.set(-74, 4, -30);
    root.position.y = 4.5;
    root.add(m.bust, back); core.visible = false; uniforms.uWide.value = 1;
    m.back = back; model = m;
    if (latest) { m.results(latest); if (paused) m.uniforms.uFront.value = 2; }
    wake();
    // Two frames later the materials are ready, so the opening can hand over without a stutter.
    requestAnimationFrame(() => requestAnimationFrame(() => dispatchEvent(new Event("hero:ready"))));
  }).catch((err) => console.warn("3D model unavailable", err));
  const camera = new THREE.PerspectiveCamera(34, 1, 1, 400);
  let px = 0, py = 0, ex = 0, ey = 0, fit = 1;
  const { wake } = run(canvas, renderer, scene, camera, (dt) => {
    clock += dt;
    const k = dt ? Math.min(1, dt * 4) : 1, ease = (u, v, q = k) => { u.value += (v - u.value) * q; };
    uniforms.uSize.value = renderer.getPixelRatio() * Math.max(1.6, high / 300);
    uniforms.uTime.value = clock + 3;
    uniforms.uSpin.value = clock * 0.09;
    uniforms.uFront.value = dt ? Math.min(2, uniforms.uFront.value + dt * 0.75) : 2;
    // Code that never finishes: its threads circle near the start and never reach the ring.
    ease(uniforms.uCut, held ? 0.3 + 0.05 * Math.sin(clock * 7) : 1.1, dt ? Math.min(1, dt * 2.2) : 1);
    ease(uniforms.uGlow, empty ? 0 : Math.min(1, 0.3 + wide / 1100)); // the threads sit closer together in a small view
    core.rotation.set(clock * 0.4, clock * 0.55, 0);
    if (model) {
      if (covered()) shown = Math.max(shown, 0.02); else shown = dt ? Math.min(1, shown + dt * 0.8) : 1;
      const lit = shown * shown * (3 - 2 * shown);
      model.update(dt, clock);
      model.bust.traverse((o) => { if (o.material && o.material.envMapIntensity !== undefined) { if (o.material.full === undefined) o.material.full = o.material.envMapIntensity; o.material.envMapIntensity = o.material.full * lit; } });
      model.uniforms.uOn.value = lit; model.back.material.opacity = lit * (0.9 + 0.1 * Math.sin(clock * 1.3));
      // The head follows the pointer a little, and breathes when left alone.
      model.head.rotation.set(0.02 * Math.sin(clock * 0.6) + ey * 0.13, 0.05 * Math.sin(clock * 0.37) - ex * 0.2, 0.012 * Math.sin(clock * 0.5));
    }
    halo.scale.setScalar(1 + 0.03 * Math.sin(clock * 2.2));
    ex += (px - ex) * k; ey += (py - ey) * k;
    names.forEach((t, g) => {
      t.visible = !view.model;
      nameR[g] += (12.5 + failing[g] * 9 - nameR[g]) * (dt ? Math.min(1, dt * 1.6) : 1);
      const a = (g + 0.41) * sector + 0.7 + uniforms.uSpin.value;
      t.position.set(RING_X + 3, Math.sin(a) * nameR[g], Math.cos(a) * nameR[g]);
    });
    let yaw = 0.86 + Math.sin(clock * 0.17) * 0.16 + ex * 0.22, tilt = 0.22 + Math.sin(clock * 0.13) * 0.06 - ey * 0.14, radius = 74 * fit;
    const aim = [-5, 0, 0];
    // Arrival: start right in front of the visor, then pull back to the full view.
    if (view.model && enter < 1) {
      if (!dt) enter = 1; else if (model && !covered()) enter = Math.min(1, enter + dt / 3.4);
      const k = model ? 1 - (1 - enter) ** 4 : 1, far = 1 - k;
      yaw += far * 0.52; tilt -= far * 0.16; radius *= 1 - far * 0.66;
      aim[0] -= far * 41; aim[1] += far * 5.2;
      if (offset) camera.setViewOffset(offset[0], offset[1], offset[2] * k, offset[3] * k, offset[0], offset[1]);
    }
    camera.position.set(Math.sin(yaw) * Math.cos(tilt) * radius, Math.sin(tilt) * radius, Math.cos(yaw) * Math.cos(tilt) * radius);
    camera.lookAt(...aim);
  }, (aspect, w, h) => {
    high = h;
    fit = Math.max(1, (aspect < 0.9 ? (view.model ? 0.88 : 1) : 1.5) / aspect) * (view.zoom || 1);
    wide = w;
    const [sx, sy] = view.shift(aspect);
    offset = [w, h, -w * sx, h * sy];
    camera.setViewOffset(w, h, offset[2], offset[3], w, h);
  });
  view.area.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || paused) return;
    px = (e.clientX / innerWidth) * 2 - 1; py = (e.clientY / innerHeight) * 2 - 1;
  });
  return {
    show(result) {
      const miss = new Float32Array(TOTAL);
      failing.fill(0);
      for (let i = 0; i < TOTAL; i++) {
        const q = result.ratio[i];
        if (q <= 1) continue;
        miss[i] = 0.36 + 0.64 * Math.min(1, Math.log10(Math.min(q, 1e6)) / 6);
        failing[Math.floor((i % COLS) / PER_FAMILY)] += 1 / (PER_FAMILY * ROWS);
      }
      load(miss);
      uniforms.uFront.value = 0;
      latest = result.ratio;
      if (model) model.results(latest);
      held = empty = false;
      wake();
    },
    wait() { load(new Float32Array(TOTAL)); failing.fill(0); uniforms.uFront.value = 2; held = true; empty = false; wake(); },
    empty() { empty = true; wake(); },
  };
}

// A label that always faces the viewer.
function tag(string) {
  const lay = text(string, 2.3), map = lay.children[0].material.map;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false }));
  sprite.scale.set(2.3 * 8, 2.3, 1);
  return sprite;
}

// Flat text lying on the ground beside the matrix.
function text(string, size) {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = 1024; c.height = 128;
  g.font = '500 88px Geist, "Segoe UI", Arial, sans-serif';
  g.fillStyle = "#a9c0b3"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(string, 512, 66);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size * 8, size), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  const lay = new THREE.Group();
  mesh.rotation.x = -Math.PI / 2;
  lay.add(mesh);
  return lay;
}

// How an AI model is tested. Items move through five stages; the grader rejects some of them.
// The stages that belong to the selected job are lit.
const STAGES = ["training data", "task", "agent", "grader", "result"];
const ROLES = { review: [1, 3], author: [1, 3], outlier: [2, 3], turing: [1, 3], longrun: [1, 2, 3], science: [1, 3], mercor: [1, 2, 3], tao: [0] };
function pipeline(canvas) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0a211c, 80, 190);
  lights(scene);
  const GAPX = 15, x0 = -30, gates = STAGES.map((name, i) => {
    const material = new THREE.MeshStandardMaterial({ color: 0x3d6457, metalness: 0.4, roughness: 0.4, emissive: 0x000000 });
    const x = x0 + i * GAPX, g = new THREE.Group();
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(6.4, 0.42, 20, 90), material);
    hoop.rotation.y = Math.PI / 2; hoop.position.set(x, 4.4, 0); g.add(hoop);
    const label = text(name, 3.3);
    label.position.set(x, 0, 11);
    scene.add(g, label);
    return { material, label: label.children[0].material };
  });
  const N = 150, items = new THREE.InstancedMesh(new THREE.SphereGeometry(0.85, 18, 14), new THREE.MeshStandardMaterial({ metalness: 0.5, roughness: 0.26 }), N);
  items.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  items.frustumCulled = false;
  scene.add(items);
  const START = -46, END = 50, GRADER = x0 + 3 * GAPX, AGENT = x0 + 2 * GAPX, dummy = new THREE.Object3D();
  let time = 40;
  function place() {
    for (let i = 0; i < N; i++) {
      const run = time * 7 + (i * (END - START)) / N, x = START + (run % (END - START)), lap = Math.floor(run / (END - START));
      const rejected = (i * 7 + lap * 3) % 5 < 2, past = x - GRADER, agent = Math.max(0, Math.min(1, (x - AGENT) / 4));
      // Streams wind around each other like strands of a rope.
      const a = i * 2.39996 + x * 0.11, wide = 1.2 + 2.6 * ((i * 0.618) % 1);
      let y = 4.4 + Math.sin(a) * wide, z = Math.cos(a) * wide, shade = 0.22 + 0.36 * agent;
      if (rejected && past > 0) { y += past * 0.35 - past * past * 0.16; z += past * 0.8 * Math.sign(z || 1); shade = 0.8; }
      dummy.position.set(x, y, z);
      dummy.scale.setScalar(y < -30 ? 0 : Math.min(1, (x - START) / 4, (END - x) / 4));
      dummy.updateMatrix();
      items.setMatrixAt(i, dummy.matrix);
      paint(items.instanceColor.array, i * 3, shade);
    }
    items.instanceMatrix.needsUpdate = items.instanceColor.needsUpdate = true;
  }
  const renderer = makeRenderer(canvas), camera = new THREE.PerspectiveCamera(30, 1, 1, 400);
  const on = new THREE.Color(0xf4ecd8), dim = new THREE.Color(0x3d6457), glow = new THREE.Color(0x6a6f76), none = new THREE.Color(0);
  const jobs = [...document.querySelectorAll("[data-role]")];
  let active = canvas.dataset.role ? ROLES[canvas.dataset.role] : ROLES.review, clock = 0, fit = 1, auto = 0, hold = false;
  const select = (job) => { active = ROLES[job.dataset.role]; jobs.forEach((j) => j.classList.toggle("active", j === job)); if (view) view.wake(); };
  let view = null;
  view = run(canvas, renderer, scene, camera, (dt) => {
    clock += dt; time += dt;
    if (dt && jobs.length && !hold && innerWidth > 860) {
      auto += dt;
      if (auto > 4.5) { auto = 0; select(jobs[(jobs.findIndex((j) => j.classList.contains("active")) + 1) % jobs.length]); }
    }
    const k = dt ? Math.min(1, dt * 5) : 1;
    gates.forEach((g, i) => {
      const lit = active.includes(i);
      g.material.color.lerp(lit ? on : dim, k); g.material.emissive.lerp(lit ? glow : none, k);
      g.label.opacity += ((lit ? 1 : 0.7) - g.label.opacity) * k;
    });
    place();
    const yaw = -0.46 + Math.sin(clock * 0.2) * 0.14, r = 76 * fit;
    camera.position.set(Math.sin(yaw) * r * 0.92, 0.4 * r, Math.cos(yaw) * r * 0.92);
    camera.lookAt(1, 3, 2);
  }, (aspect) => { fit = Math.max(1, 2.3 / aspect); });
  jobs.forEach((job) => {
    job.addEventListener("pointerenter", () => { hold = true; select(job); }, { signal: view.signal });
    job.addEventListener("pointerleave", () => { hold = false; auto = 0; }, { signal: view.signal });
  });
  const reading = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting && innerWidth <= 860) select(e.target); }), { rootMargin: "-55% 0px -35%" });
  jobs.forEach((j) => reading.observe(j));
  if (jobs.length) select(jobs.find((j) => j.classList.contains("active")) || jobs[0]);
  return () => { reading.disconnect(); view.dispose(); };
}

// Skills linked to the projects that use them, laid out by a small force simulation.
const USES = {
  Proctor: ["Python", "FastAPI", "SQLite", "pytest", "LLM agents", "Statistics", "Benchmarks"],
  "Code Judge": ["Python", "FastAPI", "Docker", "pytest", "Graders"],
  Gatehouse: ["Java", "Spring Boot", "OAuth 2.1", "JWT", "Maven", "JUnit"],
  "AI evaluation": ["Python", "NumPy", "SciPy", "pandas", "pytest", "Docker", "Linux", "Benchmarks", "Graders", "LLM agents"],
  heatfv: ["Python", "NumPy", "SciPy", "pytest"],
  odekit: ["Python", "NumPy", "SciPy", "pytest"],
  "fem-poisson": ["Python", "NumPy", "SciPy", "pytest"],
  "wave-lab": ["JavaScript"],
  "This website": ["JavaScript", "Three.js", "WebGL", "GLSL shaders"],
  "Peer Review System": ["Java", "Spring Boot", "React", "JavaScript", "MySQL"],
  "Grocery Application": ["Python", "MySQL"],
};
function skillGraph(canvas) {
  const box = canvas.parentElement, caption = document.getElementById("skill-caption");
  const names = [...Object.keys(USES), ...new Set(Object.values(USES).flat())], projects = Object.keys(USES).length;
  const links = Object.entries(USES).flatMap(([p, list]) => list.map((k) => [names.indexOf(p), names.indexOf(k)]));
  const near = names.map((_, i) => new Set(links.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : []))));
  const pos = names.map((_, i) => { const y = 1 - (2 * (i + 0.5)) / names.length, r = Math.sqrt(1 - y * y), a = i * 2.39996; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(24); });
  const d = new THREE.Vector3();
  for (let step = 0; step < 500; step++) {
    const move = pos.map((p) => p.clone().multiplyScalar(-0.012));
    for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) {
      d.subVectors(pos[i], pos[j]);
      const f = 26 / Math.max(4, d.lengthSq());
      d.normalize().multiplyScalar(f); move[i].add(d); move[j].sub(d);
    }
    for (const [a, b] of links) { d.subVectors(pos[b], pos[a]); const f = (d.length() - 11) * 0.03; d.normalize().multiplyScalar(f); move[a].add(d); move[b].sub(d); }
    pos.forEach((p, i) => { p.add(move[i]); p.y *= 0.997; });
  }
  const middle = new THREE.Box3().setFromPoints(pos).getCenter(new THREE.Vector3());
  pos.forEach((p) => p.sub(middle));
  const reach = Math.max(...pos.map((p) => p.length()));
  const scene = new THREE.Scene(), root = new THREE.Group();
  lights(scene); scene.add(root);
  const nodes = pos.map((p, i) => {
    const m = new THREE.Mesh(i < projects ? new THREE.OctahedronGeometry(2.3) : new THREE.SphereGeometry(0.8 + 0.22 * near[i].size, 24, 18), new THREE.MeshStandardMaterial({ metalness: 0.35, roughness: 0.4 }));
    m.position.copy(p); root.add(m);
    return m;
  });
  const lineGeo = new THREE.BufferGeometry().setFromPoints(links.flatMap(([a, b]) => [pos[a], pos[b]]));
  lineGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(links.length * 6), 3));
  root.add(new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ vertexColors: true })));
  const tags = names.map((n, i) => { const t = document.createElement("span"); t.className = i < projects ? "tag project" : "tag"; t.textContent = n; t.setAttribute("aria-hidden", "true"); box.append(t); return t; });

  const bright = new THREE.Color(0xffc533), plain = [new THREE.Color(0x9aa1ab), new THREE.Color(0xddd5c0)], faint = new THREE.Color(0x3d6457), wire = new THREE.Color(0x4d545d), off = new THREE.Color(0x363c44);
  let chosen = -1;
  function select(i) {
    if (i === chosen) return;
    chosen = i;
    nodes.forEach((m, k) => m.material.color.copy(k === i ? bright : near[i].has(k) ? plain[1] : faint));
    tags.forEach((t, k) => { t.classList.toggle("on", k === i); t.classList.toggle("linked", near[i].has(k)); });
    const c = lineGeo.attributes.color.array;
    links.forEach(([a, b], k) => { const q = a === i || b === i ? bright : off; q.toArray(c, k * 6); q.toArray(c, k * 6 + 3); });
    lineGeo.attributes.color.needsUpdate = true;
    const other = [...near[i]].map((k) => names[k]).join(", ");
    caption.replaceChildren(Object.assign(document.createElement("strong"), { textContent: names[i] }), ` ${i < projects ? "uses" : "is used in"} ${other}`);
  }
  const renderer = makeRenderer(canvas), camera = new THREE.PerspectiveCamera(36, 1, 1, 300);
  let yaw = 0.4, tilt = 0.18, fit = 1, auto = 0, tour = 0, hold = 0, w = 1, h = 1, drag = null;
  const order = ["Python", "AI evaluation", "Spring Boot", "pytest", "JavaScript", "MySQL", "heatfv", "Docker"].map((n) => names.indexOf(n));
  select(order[0]);
  const screen = names.map(() => [0, 0, 0]), v = new THREE.Vector3();
  const view = run(canvas, renderer, scene, camera, (dt) => {
    if (!drag) yaw += dt * 0.12;
    hold = Math.max(0, hold - dt);
    if (dt && !hold) { auto += dt; if (auto > 3.2) { auto = 0; tour = (tour + 1) % order.length; select(order[tour]); } }
    const r = reach * 3 * fit;
    camera.position.set(Math.sin(yaw) * Math.cos(tilt) * r, Math.sin(tilt) * r, Math.cos(yaw) * Math.cos(tilt) * r);
    camera.lookAt(0, -2.5, 0); // leaves room for the labels under the lowest nodes
    camera.updateMatrixWorld();
    pos.forEach((p, i) => {
      v.copy(p).project(camera);
      const x = (v.x * 0.5 + 0.5) * w, y = (0.5 - v.y * 0.5) * h;
      screen[i] = [x, y, v.z];
      tags[i].style.transform = `translate(${x.toFixed(1)}px, ${(y + 12).toFixed(1)}px) translateX(-50%)`;
    });
  }, (aspect, cw, ch) => { w = cw; h = ch; fit = Math.max(1, 1.12 / aspect); });
  const pick = (e) => {
    const b = canvas.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top;
    let best = -1, dist = 46;
    screen.forEach(([x, y], i) => { const q = Math.hypot(x - mx, y - my); if (q < dist) { dist = q; best = i; } });
    if (best >= 0) { select(best); hold = 5; view.wake(); }
  };
  canvas.addEventListener("pointerdown", (e) => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); pick(e); });
  canvas.addEventListener("pointermove", (e) => {
    if (drag) { yaw -= (e.clientX - drag[0]) * 0.007; tilt = Math.max(-0.9, Math.min(0.9, tilt + (e.clientY - drag[1]) * 0.005)); drag = [e.clientX, e.clientY]; view.wake(); }
    else if (e.pointerType === "mouse") pick(e);
  });
  for (const t of ["pointerup", "pointercancel"]) canvas.addEventListener(t, () => { drag = null; });
  return () => { tags.forEach((t) => t.remove()); view.dispose(); };
}

// The name as a Fourier series. Every letter outline is a sum of rotating circles. Each layer,
// from back to front, adds more circles, so the shapes sharpen into the name.
function outlines(lines, size, leading) {
  const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true }), font = `700 ${size}px Geist, Arial, sans-serif`;
  g.font = font;
  const w = (c.width = Math.ceil(Math.max(...lines.map((l) => g.measureText(l).width))) + 20), h = (c.height = Math.ceil(leading * lines.length) + 20);
  g.font = font; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff";
  lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * leading));
  const px = g.getImageData(0, 0, w, h).data, at = (x, y) => px[(y * w + x) * 4 + 3] / 255, next = new Map(), key = (p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`;
  // Marching squares, with the filled side always on the same hand so segments join into loops.
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const q = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], v = q.map((p) => at(...p)), cut = [];
    for (let k = 0; k < 4; k++) { const a = v[k], b = v[(k + 1) % 4]; if (a >= 0.5 !== b >= 0.5) { const f = (0.5 - a) / (b - a), m = q[k], n = q[(k + 1) % 4]; cut.push({ p: [m[0] + f * (n[0] - m[0]), m[1] + f * (n[1] - m[1])], out: a >= 0.5 }); } }
    for (let k = 0; k < cut.length; k++) if (cut[k].out) { const to = cut[(k + 1) % cut.length]; next.set(key(cut[k].p), [cut[k].p, to.p]); }
  }
  const loops = [];
  while (next.size) {
    const loop = []; let k = next.keys().next().value;
    while (next.has(k)) { const [p, to] = next.get(k); next.delete(k); loop.push(p); k = key(to); }
    if (loop.length > 24) loops.push(loop.map(([x, y]) => [x - w / 2, h / 2 - y]));
  }
  return { loops, w, h, canvas: c };
}
function signature(canvas) {
  const tall = canvas.clientWidth < 700, SIZE = 150, art = outlines(tall ? ["SAI", "AKHIL"] : ["SAI AKHIL"], SIZE, 136), unit = 24 / SIZE;
  const P = 220, TERMS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 22, 27, 33, 40, 60], L = TERMS.length, DEPTH = tall ? 46 : 58;
  const series = art.loops.map((loop) => {
    const run = [0]; for (let i = 1; i <= loop.length; i++) run.push(run[i - 1] + Math.hypot(loop[i % loop.length][0] - loop[i - 1][0], loop[i % loop.length][1] - loop[i - 1][1]));
    const z = []; for (let i = 0, j = 0; i < P; i++) { const s = (i / P) * run[loop.length]; while (run[j + 1] < s) j++; const f = (s - run[j]) / (run[j + 1] - run[j] || 1), a = loop[j], b = loop[(j + 1) % loop.length]; z.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]); }
    const top = TERMS[L - 1], coef = [];
    for (let k = -top; k <= top; k++) { let re = 0, im = 0; z.forEach(([x, y], i) => { const a = (-2 * Math.PI * k * i) / P, c = Math.cos(a), q = Math.sin(a); re += x * c - y * q; im += x * q + y * c; }); coef.push([k, re / P, im / P]); }
    return coef;
  });
  const point = (coef, terms, t) => { let x = 0, y = 0; for (const [k, re, im] of coef) if (Math.abs(k) <= terms) { const a = 2 * Math.PI * k * t, c = Math.cos(a), s = Math.sin(a); x += re * c - im * s; y += re * s + im * c; } return [x * unit, y * unit]; };
  const n = series.length * L * P, pos = new Float32Array(n * 6), layer = new Float32Array(n * 2), arc = new Float32Array(n * 2), seed = new Float32Array(n * 2), front = [];
  let o = 0;
  series.forEach((coef, g) => TERMS.forEach((terms, l) => {
    const ring = Array.from({ length: P }, (_, i) => point(coef, terms, i / P)), z = (l / (L - 1) - 1) * DEPTH;
    for (let i = 0; i < P; i++) for (const e of [0, 1]) { const q = ring[(i + e) % P]; pos.set([q[0], q[1], z], o * 3); layer[o] = l / (L - 1); arc[o] = (i + e) / P; seed[o++] = g * 0.37; }
    if (l === L - 1) front.push(ring);
  }));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aLayer", new THREE.BufferAttribute(layer, 1)); geo.setAttribute("aArc", new THREE.BufferAttribute(arc, 1)); geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  const uniforms = { uTime: { value: 0 }, uFront: { value: 1 } };
  const tube = new THREE.LineSegments(geo, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aLayer, aArc, aSeed; uniform float uTime, uFront; varying vec3 vC; varying float vA;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        float wave = exp(-pow((aLayer - uFront) * 9.0, 2.0)), run = pow(fract(aArc - uTime * 0.16 + aSeed + aLayer * 0.35), 12.0);
        vC = mix(mix(vec3(0.36, 0.40, 0.46), vec3(0.85, 0.88, 0.93), aLayer), vec3(1.0, 0.77, 0.20), smoothstep(0.55, 1.0, aLayer));
        vA = 0.12 + 0.2 * aLayer * aLayer + 0.5 * wave + 0.65 * run;
      }`,
    fragmentShader: "varying vec3 vC; varying float vA; void main() { gl_FragColor = vec4(vC, vA); }",
  }));
  // The front of the name: a filled face and a bright edge.
  const map = new THREE.CanvasTexture(art.canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(art.w * unit, art.h * unit), new THREE.MeshBasicMaterial({ map, color: 0xffc533, transparent: true, opacity: 0.9, depthWrite: false }));
  face.position.z = 0.1;
  // The rotating circles of each letter, drawing its outline.
  const ARMS = 14, pens = series.length, circles = strands(pens * ARMS * 24), arms = strands(pens * ARMS), tips = dots(pens);
  const scene = new THREE.Scene();
  scene.add(tube, face, circles.mesh, arms.mesh, tips.mesh);
  face.renderOrder = 1; circles.mesh.renderOrder = arms.mesh.renderOrder = tips.mesh.renderOrder = 2;
  const order = series.map((coef) => [...coef].filter((q) => q[0] !== 0).sort((a, b) => Math.hypot(b[1], b[2]) - Math.hypot(a[1], a[2])).slice(0, ARMS));
  const readout = Object.assign(document.createElement("p"), { className: "readout", textContent: "" });
  readout.setAttribute("aria-hidden", "true"); canvas.after(readout);
  let clock = 0;
  const draw = () => {
    const t = (clock * 0.07) % 1;
    series.forEach((coef, g) => {
      const zero = coef.find((q) => q[0] === 0); let x = zero[1] * unit, y = zero[2] * unit; const z = 5;
      order[g].forEach(([k, re, im], a) => {
        const r = Math.hypot(re, im) * unit, q = 2 * Math.PI * k * t, nx = x + (re * Math.cos(q) - im * Math.sin(q)) * unit, ny = y + (re * Math.sin(q) + im * Math.cos(q)) * unit, i = g * ARMS + a;
        for (let s = 0; s < 24; s++) { const u = (s / 24) * Math.PI * 2, v = ((s + 1) / 24) * Math.PI * 2, j = i * 24 + s; circles.place(j, [x + Math.cos(u) * r, y + Math.sin(u) * r, z], [x + Math.cos(v) * r, y + Math.sin(v) * r, z]); circles.light(j, 0, SILVER, 0.3); circles.light(j, 1, SILVER, 0.3); }
        arms.place(i, [x, y, z], [nx, ny, z]); arms.light(i, 0, SILVER, 0.9); arms.light(i, 1, SILVER, 0.9);
        x = nx; y = ny;
      });
      tips.set(g, x, y, z, SILVER, 1, 1.5);
    });
    circles.send(); arms.send(); tips.send();
    const f = (clock * 0.2) % 1.25; uniforms.uFront.value = f; uniforms.uTime.value = clock;
    const words = `Fourier series: ${TERMS[Math.min(L - 1, Math.round(Math.min(1, f) * (L - 1)))]} of ${TERMS[L - 1]} terms`;
    if (readout.textContent !== words) readout.textContent = words;
  };
  const renderer = makeRenderer(canvas, false), camera = new THREE.PerspectiveCamera(32, 1, 1, 900);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.4));
  let far = 150, px = 0, py = 0, ex = 0, ey = 0;
  const view = run(canvas, renderer, scene, camera, (dt) => {
    clock += dt; draw();
    const k = dt ? Math.min(1, dt * 4) : 1; ex += (px - ex) * k; ey += (py - ey) * k;
    const yaw = 0.34 * Math.sin(clock * 0.28) + ex * 0.55, tilt = 0.2 + 0.08 * Math.sin(clock * 0.21) - ey * 0.35;
    camera.position.set(Math.sin(yaw) * Math.cos(tilt) * far, Math.sin(tilt) * far, Math.cos(yaw) * Math.cos(tilt) * far);
    camera.lookAt(0, 0, -6);
  }, (aspect) => { far = Math.max((art.w * unit * 1.24) / aspect, art.h * unit * 1.42) / 2 / Math.tan((16 * Math.PI) / 180) + 4; });
  const look = (e) => { if (paused) return; const b = canvas.getBoundingClientRect(); px = ((e.clientX - b.left) / b.width) * 2 - 1; py = ((e.clientY - b.top) / b.height) * 2 - 1; };
  canvas.addEventListener("pointermove", look);
  canvas.addEventListener("pointerleave", () => { px = py = 0; });
  return () => { readout.remove(); view.dispose(); };
}

function hero(canvas) {
  const section = canvas.closest("section");
  const board = beam(canvas, {
    area: section, background: 0x0a211c, model: true,
    shift: (aspect) => (aspect < 0.9 ? [0.25, -0.2] : [0.215, 0.02]),
  });
  const list = ["shortcut", "bug", "rk4", "euler", "other"].map((id) => Grader.PRESETS.find((p) => p.id === id));
  const results = list.map((p) => Grader.grade(p.step));
  const name = document.getElementById("now-name"), score = document.getElementById("now-score");
  let at = 0, visible = true;
  function next() {
    const p = list[at], r = results[at];
    board.show(r);
    name.textContent = `${p.name}. ${p.note}`;
    // The result appears when the threads reach the ring.
    score.textContent = "Running 960 tests"; score.className = "";
    setTimeout(() => { score.textContent = `${r.passed} of ${r.total} tests passed`; score.className = r.passed === r.total ? "pass" : "fail"; }, paused ? 0 : 1300);
    at = (at + 1) % list.length;
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(section);
  const start = () => { next(); setInterval(() => { if (!paused && visible && !document.hidden) next(); }, 6500); };
  // During the opening the figure waits in the dark; the first test run starts on arrival.
  if (document.documentElement.classList.contains("intro")) addEventListener("intro:open", () => setTimeout(start, 900), { once: true }); else start();
}

// Grader section: the visitor picks a prepared example, which is graded in a worker and
// stopped after two seconds. The code is shown read-only.
function lab(root) {
  const code = root.querySelector("code"), status = root.querySelector("[role=status]"), note = root.querySelector(".note");
  const choices = root.querySelector(".presets"), canvas = document.getElementById("lab-canvas");
  let board = null, worker = null, timer = 0, chosen = "";
  try { board = beam(canvas, { area: canvas, background: 0x0a211c, zoom: 0.95, shift: () => [0, 0] }); }
  catch (err) { console.warn("3D grader view unavailable", err); canvas.remove(); }
  const say = (kind, head, detail) => {
    status.className = kind;
    status.replaceChildren(Object.assign(document.createElement("strong"), { textContent: head }), Object.assign(document.createElement("span"), { textContent: detail }));
  };
  const stop = () => { clearTimeout(timer); if (worker) worker.terminate(); worker = null; };
  const mark = (id, ok) => { const b = choices.querySelector(`[data-id="${id}"]`); b.dataset.verdict = ok ? "pass" : "fail"; b.title = ok ? "Accepted" : "Rejected"; };
  const reject = (why) => { stop(); mark(chosen, false); if (board) board.empty(); say("fail", "Rejected", why); };
  function choose(id) {
    const p = Grader.PRESETS.find((q) => q.id === id);
    stop();
    chosen = id;
    code.replaceChildren(...p.code.split("\n").map((line) => Object.assign(document.createElement("span"), { textContent: line + "\n", className: line.trim().startsWith("//") ? "comment" : "" })));
    note.textContent = p.note;
    choices.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
    say("", "Grading", "960 tests");
    if (id === "loop" && board) board.wait();
    worker = new Worker("grader.worker.js?v=20");
    timer = setTimeout(() => reject("Stopped after 2 seconds. The code did not finish."), 2000);
    worker.onerror = (e) => reject(e.message || "The code could not run.");
    worker.onmessage = ({ data }) => {
      if (!data.ok) { reject(data.message); return; }
      stop();
      if (board) board.show(data);
      const all = data.passed === data.total;
      mark(id, all);
      const order = Number.isFinite(data.order) && data.order > 0.5 ? ` Measured order of accuracy: ${data.order.toFixed(1)}.` : "";
      say(all ? "pass" : "fail", all ? "Accepted" : "Rejected", `${data.passed} of ${data.total} tests passed in ${Math.max(1, Math.round(data.ms))} ms.${order}`);
    };
    worker.postMessage(id);
  }
  Grader.PRESETS.forEach((p) => {
    const b = Object.assign(document.createElement("button"), { type: "button", textContent: p.name });
    b.dataset.id = p.id;
    b.addEventListener("click", () => choose(p.id));
    choices.append(b);
  });
  root.hidden = false;
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); choose("bug"); } }, { rootMargin: "-80px" }).observe(root);
}

const button = document.getElementById("motion");
function label() { if (button) button.textContent = paused ? "Play animations" : "Pause animations"; }
if (button) {
  button.hidden = false;
  label();
  button.addEventListener("click", () => { paused = !paused; label(); dispatchEvent(new Event("scenes:wake")); });
}

// If WebGL or a data file is unavailable, the still image behind the canvas stays visible.
await document.fonts.load('500 88px Geist').catch(() => {}); // the 3D labels use it
const main = document.getElementById("hero-canvas");
if (main) try { hero(main); } catch (err) { console.warn("3D hero unavailable", err); main.remove(); document.querySelector(".now").remove(); }
const examples = document.getElementById("lab");
if (examples) lab(examples);
lazy("canvas[data-scene]", project);
lazy("#pipeline", pipeline);
lazy("#signature", signature);
lazy("#skill-graph", skillGraph);
lazy("#credential-canvas", credentials);
const lessons = document.getElementById("ai-canvas");
if (lessons) {
  let begun = false;
  const begin = () => {
    if (begun) return;
    begun = true;
    try { learn(lessons); } catch (err) { console.warn("3D lessons unavailable", err); lessons.closest(".stage").remove(); }
  };
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); begin(); } }, { rootMargin: "500px" }).observe(lessons);
  const asked = () => { if (/^#ai-/.test(location.hash)) begin(); };
  addEventListener("hashchange", asked);
  asked();
}
models();
