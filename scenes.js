// 3D scenes. The test matrix shows live results from grader.js. The project scenes show solver
// output: waves are computed live by sim.js (from wave-lab); the rest is exported from
// heatfv, odekit and fem-poisson.
import * as THREE from "./assets/vendor/three.module.min.js";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
let paused = reduce;

// One color scale for every scene: black, graphite, silver, orange.
const STOPS = [[0, "#15171a"], [0.35, "#5b616a"], [0.62, "#b4bac2"], [0.8, "#ff6a2b"], [1, "#ffd8c4"]];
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
  scene.add(new THREE.HemisphereLight(0xdfe5ee, 0x0c0d0f, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 3.2);
  key.position.set(-30, 50, -30);
  const fill = new THREE.DirectionalLight(0xcfd6e0, 1.1);
  fill.position.set(40, 30, 50);
  scene.add(key, fill);
}

// A field of metal pillars whose heights follow the wave equation.
function waveField(scene, { nx, ny, height, setup, drive, mask, rough = 0.42 }) {
  const sim = new WaveSim(nx, ny, { courant: 0.5 });
  sim.setAbsorbingEdges(14);
  if (setup) setup(sim);
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.84, 9, 0.84),
    new THREE.MeshStandardMaterial({ metalness: rough > 0.5 ? 0.1 : 0.35, roughness: rough }),
    nx * ny
  );
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(nx * ny * 3), 3);
  mesh.frustumCulled = false;
  const m = new THREE.Matrix4();
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    m.setPosition(x - nx / 2, -4.5, y - ny / 2);
    mesh.setMatrixAt(y * nx + x, m);
  }
  scene.add(mesh);

  function write() {
    const pos = mesh.instanceMatrix.array, col = mesh.instanceColor.array;
    for (let i = 0; i < sim.u.length; i++) {
      const wall = sim.wall[i], u = sim.u[i];
      pos[i * 16 + 13] = -4.5 + (wall ? 2.6 : Math.max(-1.4, Math.min(1.4, u)) * height) + (mask && mask[i] ? 3 : 0);
      paint(col, i * 3, mask && mask[i] ? 0.8 + u * 0.22 : wall ? 0.6 : 0.24 + u * (mask ? 0.4 : 0.95));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }
  const step = (n) => { for (let k = 0; k < n; k++) { drive(sim); sim.step(); } };
  step(420);
  write();
  let carry = 0;
  return { sim, update(dt) { carry = Math.min(4, carry + dt * 60); const n = carry | 0; carry -= n; step(n); write(); } };
}

function surface(positions, index, values) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const colors = new Float32Array(positions.length);
  values.forEach((v, i) => paint(colors, i * 3, 0.1 + v * 0.85));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: 0.1, roughness: 0.68, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  })));
  group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x08090a, wireframe: true, transparent: true, opacity: 0.28 })));
  return group;
}

const load = (name) => fetch(`assets/data/${name}.json`).then((r) => {
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r.json();
});

const builders = {
  async wave(root) {
    const ny = 72, mid = ny / 2;
    const field = waveField(root, {
      nx: 108, ny, height: 3.4,
      setup(sim) {
        for (let y = 0; y < ny; y++) {
          if (Math.abs(Math.abs(y - mid) - 11) <= 3) continue;
          for (let x = 40; x < 43; x++) sim.wall[sim.index(x, y)] = 1;
        }
      },
      drive(sim) {
        const v = 0.42 * Math.min(1, sim.steps / 80) * Math.sin((2 * Math.PI * 0.5 * sim.steps) / 11);
        for (let y = 8; y < ny - 8; y++) sim.u[sim.index(14, y)] = v;
      },
    });
    return { radius: 128, tilt: 0.78, update: field.update };
  },
  async heat(root) {
    const d = await load("heat"), n = d.nx * d.ny;
    const p = new Float32Array(n * 3), idx = [], v = d.v.map((t) => (t - d.min) / (d.max - d.min));
    for (let y = 0; y < d.ny; y++) for (let x = 0; x < d.nx; x++) {
      const i = y * d.nx + x;
      p.set([(x / (d.nx - 1) - 0.5) * 64, v[i] * 20 - 9, (0.5 - y / (d.ny - 1)) * 32], i * 3);
      if (x && y) idx.push(i, i - 1, i - d.nx - 1, i, i - d.nx - 1, i - d.nx);
    }
    root.add(surface(p, idx, v.map((t) => t ** 1.9)));
    return { radius: 78, tilt: 0.5 };
  },
  async fem(root) {
    const d = await load("fem"), max = Math.max(...d.u), p = new Float32Array(d.u.length * 3);
    d.u.forEach((u, i) => p.set([d.p[2 * i] * 21, (u / max) * 18 - 8, -d.p[2 * i + 1] * 21], i * 3));
    root.add(surface(p, d.t, d.u.map((u) => u / max)));
    return { radius: 76, tilt: 0.55 };
  },
  async lorenz(root) {
    const d = await load("lorenz"), pts = [];
    for (let i = 0; i < d.p.length; i += 3) pts.push(new THREE.Vector3(d.p[i], d.p[i + 2] - 25, d.p[i + 1]));
    const SEG = pts.length - 1, RAD = 5;
    const curve = new THREE.CatmullRomCurve3(pts);
    // Sample by index, not arc length, so the tube and the moving point line up.
    curve.getPointAt = curve.getPoint;
    curve.getTangentAt = curve.getTangent;
    const geo = new THREE.TubeGeometry(curve, SEG, 0.16, RAD);
    const col = new Float32Array(geo.attributes.position.count * 3);
    let top = 0;
    const speed = pts.map((q, i) => { const s = i ? q.distanceTo(pts[i - 1]) : 0; top = Math.max(top, s); return s; });
    for (let i = 0; i <= SEG; i++) for (let j = 0; j <= RAD; j++) paint(col, (i * (RAD + 1) + j) * 3, 0.28 + 0.6 * (speed[i] / top));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    root.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.5 })));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.8, 20, 14), new THREE.MeshBasicMaterial({ color: 0xff6a2b }));
    root.add(head);
    let at = SEG * 0.6;
    const draw = () => {
      const i = Math.min(SEG, at | 0);
      geo.setDrawRange(0, i * RAD * 6);
      head.position.copy(pts[i]);
    };
    draw();
    return { radius: 74, tilt: 0.16, update(dt) { at += dt * 110; if (at > SEG + 400) at = 200; draw(); } };
  },
};

// Three small models for the services, also used on the case studies page.
Object.assign(builders, {
  // A cube of tests: most pass, a few fail.
  async cubes(root) {
    const bad = new Set([2, 13, 21]), list = [];
    const box = new THREE.BoxGeometry(5, 5, 5);
    for (let i = 0; i < 27; i++) {
      const b = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: bad.has(i) ? 0xff6a2b : 0x8a919b, metalness: 0.35, roughness: 0.4 }));
      b.home = new THREE.Vector3((i % 3) - 1, (((i / 3) | 0) % 3) - 1, ((i / 9) | 0) - 1);
      b.position.copy(b.home).multiplyScalar(6);
      root.add(b); list.push([b, bad.has(i)]);
    }
    let t = 0.8;
    const place = () => list.forEach(([b, f]) => b.position.copy(b.home).multiplyScalar(6 + (f ? 7 : 1.2) * Math.max(0, Math.sin(t))));
    place();
    return { radius: 58, tilt: 0.5, update(dt) { t += dt * 0.9; place(); } };
  },
  // A vibrating plate, the sum of two of its natural modes.
  async plate(root) {
    const N = 44, n = N * N, p = new Float32Array(n * 3), idx = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      p[i * 3] = (x / (N - 1) - 0.5) * 34; p[i * 3 + 2] = (y / (N - 1) - 0.5) * 34;
      if (x && y) idx.push(i, i - N - 1, i - 1, i, i - N, i - N - 1);
    }
    const group = surface(p, idx, new Array(n).fill(0.4)), geo = group.children[0].geometry;
    root.add(group);
    let t = 0.4;
    const bend = () => {
      const q = geo.attributes.position.array, c = geo.attributes.color.array;
      for (let i = 0; i < n; i++) {
        const u = ((i % N) / (N - 1)) * Math.PI, v = (((i / N) | 0) / (N - 1)) * Math.PI;
        const z = Math.sin(2 * u) * Math.sin(v) * Math.cos(t) + 0.6 * Math.sin(u) * Math.sin(3 * v) * Math.cos(t * 1.7);
        q[i * 3 + 1] = z * 6.5; paint(c, i * 3, 0.42 + z * 0.36);
      }
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
      geo.computeVertexNormals();
    };
    bend();
    return { radius: 62, tilt: 0.55, update(dt) { t += dt * 1.6; bend(); } };
  },
  // A web application: interface, API and database, with requests moving between them.
  async stack(root) {
    const level = [11, 0, -11], metal = (c) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.35, roughness: 0.42 });
    level.forEach((y) => { const p = new THREE.Mesh(new THREE.BoxGeometry(28, 1, 20), metal(0x3b4047)); p.position.y = y; root.add(p); });
    const add = (w, h, d, x, y, z, c = 0xa4abb5) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), metal(c)); b.position.set(x, y, z); root.add(b); };
    add(25, 0.6, 2.4, 0, 11.8, -7.6); add(7, 0.6, 12, -9, 11.8, 1); add(16, 0.6, 5.4, 4.5, 11.8, -2.3); add(16, 0.6, 5.4, 4.5, 11.8, 4.3);
    for (let i = 0; i < 5; i++) add(3, 2.2, 14, -10 + i * 5, 1.6, 0);
    for (let i = 0; i < 3; i++) { const d = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 4.4, 28), metal(0xa4abb5)); d.position.set(-8.5 + i * 8.5, -8.3, 0); root.add(d); }
    const dots = Array.from({ length: 8 }, (_, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), new THREE.MeshBasicMaterial({ color: 0xff6a2b })); m.seed = i / 8; m.position.set(-10.5 + (i % 4) * 7, 0, i < 4 ? 8.6 : -8.6); root.add(m); return m; });
    let t = 0;
    const move = () => dots.forEach((m, i) => { const k = (t * 0.28 + m.seed) % 1; m.position.y = 11 - 22 * (i % 2 ? k : 1 - k); });
    move();
    return { radius: 62, tilt: 0.42, update(dt) { t += dt; move(); } };
  },
});

// Several small models drawn by one renderer, to keep the number of 3D views low.
function services() {
  const views = [...document.querySelectorAll("canvas[data-model]")];
  if (!views.length) return;
  let on = false, last = 0, ready = null;
  async function build() {
    const surfaceCanvas = document.createElement("canvas"), renderer = makeRenderer(surfaceCanvas);
    const items = await Promise.all(views.map(async (canvas) => {
      const scene = new THREE.Scene(), root = new THREE.Group();
      lights(scene); scene.add(root);
      return { canvas, scene, view: await builders[canvas.dataset.model](root), yaw: -0.6, pen: canvas.getContext("2d") };
    }));
    const camera = new THREE.PerspectiveCamera(34, 1, 1, 300), ratio = Math.min(devicePixelRatio, 1.5);
    return (dt) => {
      const w = Math.round(views[0].clientWidth), h = Math.round(views[0].clientHeight);
      if (!w || !h) return;
      renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
      for (const it of items) {
        it.yaw += dt * 0.3;
        if (dt) it.view.update(dt);
        const fit = it.view.radius * Math.max(1, 1.15 / (w / h)), t = it.view.tilt;
        camera.aspect = w / h; camera.updateProjectionMatrix();
        camera.position.set(Math.sin(it.yaw) * Math.cos(t) * fit, Math.sin(t) * fit, Math.cos(it.yaw) * Math.cos(t) * fit);
        camera.lookAt(0, 0, 0);
        renderer.render(it.scene, camera);
        if (it.canvas.width !== surfaceCanvas.width || it.canvas.height !== surfaceCanvas.height) { it.canvas.width = surfaceCanvas.width; it.canvas.height = surfaceCanvas.height; }
        it.pen.drawImage(surfaceCanvas, 0, 0);
        it.canvas.classList.add("ready");
      }
    };
  }
  async function loop(now) {
    if (!on) return;
    const draw = await ready;
    draw(paused ? 0 : Math.min(0.05, (now - last) / 1000));
    last = now;
    if (!paused) requestAnimationFrame(loop);
  }
  new IntersectionObserver(([e]) => {
    const was = on; on = e.isIntersecting;
    if (on && !ready) { ready = build(); ready.catch((err) => console.warn("3D models unavailable", err)); }
    if (on && !was) requestAnimationFrame(loop);
  }, { rootMargin: "120px" }).observe(views[0].closest("section"));
  addEventListener("scenes:wake", () => requestAnimationFrame(loop));
}

function makeRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setClearColor(0x0c0d0f);
  return renderer;
}

// Draws only while the canvas is on screen. Returns wake() to draw again and dispose() to free the GPU.
function run(canvas, renderer, scene, camera, frame, onResize) {
  let last = 0, visible = false, queued = false, dead = false;
  const off = new AbortController();
  const wake = () => { if (!queued && visible && !dead) { queued = true; requestAnimationFrame(tick); } };
  function tick(now) {
    queued = false;
    if (dead) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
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
  const view = await builders[canvas.dataset.scene](root);
  const renderer = makeRenderer(canvas);
  renderer.setClearColor(0x131518);
  lights(scene);
  scene.add(root);
  const camera = new THREE.PerspectiveCamera(38, 1, 1, 400);
  let yaw = -0.55, tilt = view.tilt, radius = view.radius, drag = null;
  const { wake, dispose } = run(canvas, renderer, scene, camera, (dt) => {
    if (!drag) yaw += dt * 0.14;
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
  return dispose;
}

// The test matrix: one block per test from grader.js. Columns are problems, rows are step sizes.
// Height is the error on a log scale, so a block that rises through the tolerance frame has failed.
const LEVEL = 3.2, GAP = 1.1;
function matrix(canvas, view) {
  const { ROWS, COLS, PER_FAMILY, FAMILIES, TOTAL } = Grader;
  const WIDTH = COLS + GAP * (FAMILIES.length - 1);
  const scene = new THREE.Scene();
  lights(scene);
  const geometry = new THREE.BoxGeometry(0.82, 1, 0.82);
  geometry.translate(0, 0.5, 0);
  const blocks = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ metalness: 0.35, roughness: 0.42 }), TOTAL);
  blocks.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(TOTAL * 3), 3);
  blocks.frustumCulled = false;
  scene.add(blocks);
  const colX = (c) => c + GAP * Math.floor(c / PER_FAMILY) - WIDTH / 2 + 0.5;
  const rowZ = (r) => ROWS / 2 - r - 0.5;
  const m = new THREE.Matrix4();
  for (let i = 0; i < TOTAL; i++) blocks.setMatrixAt(i, m.makeTranslation(colX(i % COLS), 0, rowZ((i / COLS) | 0)));

  // Tolerance frame, one per family.
  const frame = new THREE.LineBasicMaterial({ color: 0xf2f3f5, transparent: true, opacity: 0.75 });
  const pane = new THREE.MeshBasicMaterial({ color: 0xf2f3f5, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false });
  FAMILIES.forEach((family, g) => {
    const x = (colX(g * PER_FAMILY) + colX((g + 1) * PER_FAMILY - 1)) / 2;
    const plane = new THREE.PlaneGeometry(PER_FAMILY + 0.3, ROWS + 0.3).rotateX(-Math.PI / 2);
    const sheet = new THREE.Mesh(plane, pane), edge = new THREE.LineSegments(new THREE.EdgesGeometry(plane), frame);
    sheet.position.set(x, LEVEL, 0);
    edge.position.copy(sheet.position);
    const name = text(family.name, 2);
    name.position.set(x, 0, ROWS / 2 + 2.2);
    scene.add(sheet, edge, name);
  });
  const axis = text("smaller steps", 2);
  axis.rotation.y = Math.PI / 2;
  axis.position.set(-WIDTH / 2 - 2.2, 0, 0);
  scene.add(axis);

  const scan = new THREE.Mesh(new THREE.BoxGeometry(WIDTH + 2, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: 0xff6a2b }));
  scene.add(scan);

  const now = new Float32Array(TOTAL).fill(0.3), goal = new Float32Array(TOTAL).fill(0.3), fails = new Uint8Array(TOTAL);
  let front = ROWS + 1, held = false;
  const height = (q) => Math.max(0.3, Math.min(13, LEVEL + 1.45 * Math.log10(Math.max(q, 1e-9))));
  function write(dt) {
    const pos = blocks.instanceMatrix.array, col = blocks.instanceColor.array, ease = dt ? 1 - Math.exp(-dt * 9) : 1;
    for (let i = 0; i < TOTAL; i++) {
      const graded = ((i / COLS) | 0) <= front, target = graded ? goal[i] : 0.3;
      now[i] += (target - now[i]) * ease;
      pos[i * 16 + 5] = now[i];
      const over = now[i] - LEVEL;
      if (graded && fails[i] && over > 0) paint(col, i * 3, 0.74 + Math.min(0.16, over * 0.03));
      else paint(col, i * 3, graded ? 0.3 + 0.28 * Math.min(1, now[i] / LEVEL) : 0.14);
    }
    blocks.instanceMatrix.needsUpdate = true;
    blocks.instanceColor.needsUpdate = true;
    scan.visible = front < ROWS;
    scan.position.set(0, LEVEL, rowZ(front));
  }

  const renderer = makeRenderer(canvas);
  renderer.setClearColor(view.background);
  const camera = new THREE.PerspectiveCamera(34, 1, 1, 400);
  let clock = 0, px = 0, py = 0, ex = 0, ey = 0, fit = 1;
  const { wake } = run(canvas, renderer, scene, camera, (dt) => {
    clock += dt;
    if (held) front = Math.max(-1, Math.sin(clock * 9) * 0.4); else if (front < ROWS) front += dt ? dt * 15 : ROWS;
    write(dt);
    const k = dt ? Math.min(1, dt * 4) : 1;
    ex += (px - ex) * k; ey += (py - ey) * k;
    const yaw = -0.42 + Math.sin(clock * 0.16) * 0.22 + ex * 0.3, tilt = 0.5 - ey * 0.12, radius = 78 * fit;
    camera.position.set(Math.sin(yaw) * Math.cos(tilt) * radius, Math.sin(tilt) * radius, Math.cos(yaw) * Math.cos(tilt) * radius);
    camera.lookAt(0, 1.5, 0);
  }, (aspect, w, h) => {
    fit = Math.max(1, (aspect < 0.9 ? 1.25 : 1.7) / aspect) * (view.zoom || 1);
    const [sx, sy] = view.shift(aspect);
    camera.setViewOffset(w, h, -w * sx, h * sy, w, h);
  });
  view.area.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || paused) return;
    px = (e.clientX / innerWidth) * 2 - 1; py = (e.clientY / innerHeight) * 2 - 1;
  });
  return {
    show(result) {
      for (let i = 0; i < TOTAL; i++) { goal[i] = height(result.ratio[i]); fails[i] = !(result.ratio[i] <= 1); }
      held = false;
      front = paused ? ROWS : -1;
      wake();
    },
    // While a submission runs, the scan waits at the first row. If it never finishes, the board empties.
    wait() { goal.fill(0.3); fails.fill(0); front = -1; held = true; wake(); },
    empty() { goal.fill(0.02); fails.fill(0); held = false; front = ROWS; wake(); },
  };
}

// Flat text lying on the ground beside the matrix.
function text(string, size) {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = 1024; c.height = 128;
  g.font = '500 88px Geist, "Segoe UI", Arial, sans-serif';
  g.fillStyle = "#a9afb8"; g.textAlign = "center"; g.textBaseline = "middle";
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
const ROLES = { turing: [1, 3], mercor: [1, 2, 3], tao: [0] };
function pipeline(canvas) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0c0d0f, 80, 190);
  lights(scene);
  const GAPX = 15, x0 = -30, gates = STAGES.map((name, i) => {
    const material = new THREE.MeshStandardMaterial({ color: 0x4a5058, metalness: 0.4, roughness: 0.4, emissive: 0x000000 });
    const x = x0 + i * GAPX, g = new THREE.Group();
    const bar = (h, d, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(1, h, d), material); b.position.set(x, y, z); g.add(b); };
    bar(10, 0.9, 5, -6); bar(10, 0.9, 5, 6); bar(0.9, 12.9, 10, 0);
    const label = text(name, 3.3);
    label.position.set(x, 0, 11);
    scene.add(g, label);
    return { material, label: label.children[0].material };
  });
  const rail = new THREE.MeshStandardMaterial({ color: 0x2a2e34, metalness: 0.3, roughness: 0.6 });
  for (const z of [-4, 0, 4]) { const b = new THREE.Mesh(new THREE.BoxGeometry(96, 0.25, 0.35), rail); b.position.set(2, 0.6, z); scene.add(b); }

  const N = 66, items = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial({ metalness: 0.3, roughness: 0.4 }), N);
  items.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  items.frustumCulled = false;
  scene.add(items);
  const START = -46, END = 50, GRADER = x0 + 3 * GAPX, AGENT = x0 + 2 * GAPX, dummy = new THREE.Object3D();
  let time = 40;
  function place() {
    for (let i = 0; i < N; i++) {
      const run = time * 7 + (i * (END - START)) / N, x = START + (run % (END - START)), lap = Math.floor(run / (END - START));
      const rejected = (i * 7 + lap * 3) % 5 < 2, past = x - GRADER, agent = Math.max(0, Math.min(1, (x - AGENT) / 4));
      let y = 1.9, turn = 0, shade = 0.16 + 0.4 * agent;
      if (rejected && past > 0) { y -= past * past * 0.22 - past * 0.5; turn = past * 0.22; shade = 0.8; }
      dummy.position.set(x, y, ((i % 3) - 1) * 4);
      dummy.rotation.set(turn, 0, -turn * 1.4);
      dummy.scale.setScalar(y < -30 ? 0 : Math.min(1, (x - START) / 4, (END - x) / 4));
      dummy.updateMatrix();
      items.setMatrixAt(i, dummy.matrix);
      paint(items.instanceColor.array, i * 3, shade);
    }
    items.instanceMatrix.needsUpdate = items.instanceColor.needsUpdate = true;
  }
  const renderer = makeRenderer(canvas), camera = new THREE.PerspectiveCamera(30, 1, 1, 400);
  const on = new THREE.Color(0xf2f3f5), dim = new THREE.Color(0x4a5058), glow = new THREE.Color(0x6a6f76), none = new THREE.Color(0);
  const jobs = [...document.querySelectorAll("[data-role]")];
  let active = canvas.dataset.role ? ROLES[canvas.dataset.role] : [1, 3], clock = 0, fit = 1, auto = 0, hold = false;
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
    camera.lookAt(1, 2, 3);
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
  heatfv: ["Python", "NumPy", "SciPy", "pytest"],
  odekit: ["Python", "NumPy", "SciPy", "pytest"],
  "fem-poisson": ["Python", "NumPy", "SciPy", "pytest"],
  "AI evaluation": ["Python", "NumPy", "SciPy", "pandas", "pytest", "Docker", "Linux"],
  "wave-lab": ["JavaScript"],
  "Peer Review System": ["Java", "Spring Boot", "React", "JavaScript", "MySQL"],
  "Grocery Application": ["Python", "MySQL"],
};
function skillGraph(canvas) {
  const box = canvas.parentElement, caption = document.getElementById("skill-caption");
  const names = [...Object.keys(USES), ...new Set(Object.values(USES).flat())], projects = Object.keys(USES).length;
  const links = Object.entries(USES).flatMap(([p, list]) => list.map((k) => [names.indexOf(p), names.indexOf(k)]));
  const near = names.map((_, i) => new Set(links.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : []))));
  const pos = names.map((_, i) => { const y = 1 - (2 * (i + 0.5)) / names.length, r = Math.sqrt(1 - y * y), a = i * 2.39996; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(18); });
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
    const m = new THREE.Mesh(i < projects ? new THREE.BoxGeometry(2.6, 2.6, 2.6) : new THREE.SphereGeometry(0.8 + 0.22 * near[i].size, 24, 18), new THREE.MeshStandardMaterial({ metalness: 0.35, roughness: 0.4 }));
    m.position.copy(p); root.add(m);
    return m;
  });
  const lineGeo = new THREE.BufferGeometry().setFromPoints(links.flatMap(([a, b]) => [pos[a], pos[b]]));
  lineGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(links.length * 6), 3));
  root.add(new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ vertexColors: true })));
  const tags = names.map((n, i) => { const t = document.createElement("span"); t.className = i < projects ? "tag project" : "tag"; t.textContent = n; t.setAttribute("aria-hidden", "true"); box.append(t); return t; });

  const bright = new THREE.Color(0xff6a2b), plain = [new THREE.Color(0x9aa1ab), new THREE.Color(0xd5dae0)], faint = new THREE.Color(0x4a5058), wire = new THREE.Color(0x4d545d), off = new THREE.Color(0x363c44);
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

// The name, raised in the same blocks, with waves from the solver running through it.
function signature(canvas) {
  const tall = canvas.clientWidth < 700, nx = tall ? 76 : 128, ny = tall ? 54 : 40, lines = tall ? ["SAI", "AKHIL"] : ["SAI AKHIL"];
  const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
  c.width = nx; c.height = ny;
  g.font = `700 ${tall ? 21 : 25}px Geist, Arial, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff";
  lines.forEach((l, i) => g.fillText(l, nx / 2, ny / 2 + 1 + (i - (lines.length - 1) / 2) * 21));
  const px = g.getImageData(0, 0, nx, ny).data, mask = new Uint8Array(nx * ny).map((_, i) => (px[i * 4 + 3] > 110 ? 1 : 0));
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0c0d0f, tall ? 140 : 90, tall ? 240 : 170);
  lights(scene);
  let beat = 0;
  const field = waveField(scene, { nx, ny, height: 2.6, mask, rough: 0.7, drive(sim) { if (sim.steps % 130 === 0) { beat++; sim.addPulse(nx * (0.15 + 0.7 * ((beat * 0.618) % 1)), ny * (0.2 + 0.6 * ((beat * 0.382) % 1)), 1, 3); } } });
  const renderer = makeRenderer(canvas), camera = new THREE.PerspectiveCamera(32, 1, 1, 400);
  let clock = 0, fit = 1;
  const view = run(canvas, renderer, scene, camera, (dt) => {
    clock += dt;
    if (dt) field.update(dt);
    const yaw = Math.sin(clock * 0.22) * 0.11, r = fit;
    camera.position.set(Math.sin(yaw) * r * 0.62, r * 0.78, Math.cos(yaw) * r * 0.62);
    camera.lookAt(0, 0, 1);
  }, (aspect) => { fit = ((nx * 1.06) / 2 / Math.tan((16 * Math.PI) / 180)) / aspect; fit = Math.max(fit, 62); });
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), mouse = new THREE.Vector2();
  let lx = 0, ly = 0;
  const ripple = (e, size) => {
    if (paused || (size < 1 && Math.hypot(e.clientX - lx, e.clientY - ly) < 20)) return;
    lx = e.clientX; ly = e.clientY;
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(mouse.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), camera);
    if (ray.ray.intersectPlane(ground, hit)) field.sim.addPulse(hit.x + nx / 2, hit.z + ny / 2, size, 2.4);
  };
  canvas.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") ripple(e, 0.5); });
  canvas.addEventListener("pointerdown", (e) => ripple(e, 1.2));
  return view.dispose;
}

function hero(canvas) {
  const section = canvas.closest("section");
  const board = matrix(canvas, {
    area: section, background: 0x0c0d0f,
    shift: (aspect) => (aspect < 0.9 ? [0, -0.17] : [0.17, 0.03]),
  });
  const list = ["shortcut", "bug", "rk4", "euler", "other"].map((id) => Grader.PRESETS.find((p) => p.id === id));
  const results = list.map((p) => Grader.grade(Grader.compile(p.code)));
  const name = document.getElementById("now-name"), score = document.getElementById("now-score");
  let at = 0, visible = true;
  function next() {
    const p = list[at], r = results[at];
    board.show(r);
    name.textContent = `${p.name}. ${p.note}`;
    score.textContent = `${r.passed} of ${r.total} tests passed`;
    score.className = r.passed === r.total ? "pass" : "fail";
    at = (at + 1) % list.length;
  }
  next();
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(section);
  setInterval(() => { if (!paused && visible && !document.hidden) next(); }, 6500);
}

// Grader section: the visitor picks a prepared example, which is graded in a worker and
// stopped after two seconds. The code is shown read-only.
function lab(root) {
  const code = root.querySelector("code"), status = root.querySelector("[role=status]"), note = root.querySelector(".note");
  const choices = root.querySelector(".presets"), canvas = document.getElementById("lab-canvas");
  let board = null, worker = null, timer = 0, chosen = "";
  try { board = matrix(canvas, { area: canvas, background: 0x131518, zoom: 0.8, shift: () => [0, 0.01] }); }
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
    worker = new Worker("grader.worker.js");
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
services();
