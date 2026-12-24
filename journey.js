// The journey. One road, eight places, one person walking it. Scrolling moves him along the road;
// nothing plays by itself, so the visitor sets the pace. At the end he stands still, and the
// skills, projects and work he picked up on the way circle him and can be opened.
//
// Everything is built from simple shapes in code: there are no downloaded models or images.
import * as THREE from "./assets/vendor/three.module.min.js";
import { loadHuman } from "./human.js";
import { sfx } from "./feel.js";

const section = document.getElementById("journey");
const canvas = document.getElementById("journey-canvas");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---- what the hub shows. Each entry is something real, with where it was done and what it solved.
const NODES = [
  { kind: "project", name: "Proctor", where: "Personal project · Python, FastAPI · 118 tests",
    what: "An evaluation lab for AI agents. It runs a model on 24 tasks and grades every attempt into one of ten named outcomes.",
    solved: "A single pass rate hides what went wrong. Proctor names each kind of failure, puts a confidence interval on every rate, and measures the AI judge against answers labelled by hand.",
    links: [["Code", "https://github.com/Akhil30748/proctor"], ["Case study", "portfolio.html#proctor"]] },
  { kind: "project", name: "Gatehouse", where: "Personal project · Java 21, Spring Boot · 206 tests",
    what: "An OAuth 2.1 authorization server and an API gateway, written from the published specifications with no security framework.",
    solved: "A stolen token should be useless. Each token is tied to the client's own key, a reused refresh token ends the sign-in, and the gateway limits each caller and cuts off a failing service.",
    links: [["Code", "https://github.com/Akhil30748/gatehouse"], ["Case study", "portfolio.html#gatehouse"]] },
  { kind: "project", name: "Code Judge", where: "Personal project · Python, FastAPI, Docker · 192 tests",
    what: "An online judge where people submit Python solutions and a server grades them.",
    solved: "Most judges can be beaten by memorising answers. This one writes new tests for every submission and runs the code in a locked-down container, so a shortcut scores nothing.",
    links: [["Code", "https://github.com/Akhil30748/code-judge"], ["Case study", "portfolio.html#codejudge"]] },
  { kind: "project", name: "wave-lab", where: "Open source · JavaScript · live demo",
    what: "A wave equation simulator that runs in the browser. Add ripples, draw walls and change the wavelength while it runs.",
    solved: "A simulation is only useful if it is right. The tests hold the energy drift under 1e-10 over 3,000 steps.",
    links: [["Open the demo", "https://akhil30748.github.io/wave-lab/"], ["Code", "https://github.com/Akhil30748/wave-lab"]] },
  { kind: "project", name: "heatfv", where: "Open source · Python, NumPy",
    what: "A finite-volume solver for steady and transient heat conduction, with layered materials and three kinds of boundary.",
    solved: "Checked against exact solutions: the measured order of accuracy is 2.00, and heat in equals heat out to better than 1e-10.",
    links: [["Code", "https://github.com/Akhil30748/heatfv"], ["Case study", "portfolio.html#heatfv"]] },
  { kind: "project", name: "odekit", where: "Open source · Python, NumPy",
    what: "Three solvers for differential equations: RK4, adaptive Dormand–Prince and an implicit method for stiff problems.",
    solved: "Each solver is tested for the accuracy the theory promises. RK4 measures 4.02 against a theoretical 4.",
    links: [["Code", "https://github.com/Akhil30748/odekit"], ["Case study", "portfolio.html#odekit"]] },
  { kind: "project", name: "fem-poisson", where: "Open source · Python",
    what: "A finite-element solver for diffusion problems on triangular meshes, including shapes that are not rectangles.",
    solved: "Measured convergence matches theory: 1.99 against 2.",
    links: [["Code", "https://github.com/Akhil30748/fem-poisson"], ["Case study", "portfolio.html#fem"]] },

  { kind: "work", name: "Mercor", where: "Contract, remote · Nov 2026 to now",
    what: "Benchmark author and reviewer for scientific computing tasks, and author of long-running coding tasks where an AI agent rebuilds a scientific program.",
    solved: "A benchmark is only fair if its grader is. I redesigned one grader so each run starts clean, and built hidden tests that handled 13 injected faults and 6 invalid submissions correctly.",
    links: [["Experience", "#experience"]] },
  { kind: "work", name: "Turing", where: "Contract, remote · Oct to Dec 2026",
    what: "Built five mechanical engineering tasks that AI agents solve in a Linux terminal.",
    solved: "Graders must survive bad input. Mine were tested with more than 2,000 malformed inputs and over 20 deliberately wrong submissions.",
    links: [["Experience", "#experience"]] },
  { kind: "work", name: "Outlier", where: "Freelance, remote · Dec 2026 to now",
    what: "Compare pairs of AI coding-assistant answers to real developer prompts and judge which one a developer would prefer.",
    solved: "A verdict needs a reason. Each one is rated against a written rubric, with the differences that decided it written down.",
    links: [["Experience", "#experience"]] },
  { kind: "work", name: "Tao Digitals", where: "Hyderabad · Jun to Sep 2026",
    what: "My first AI role: labelling and validating text, image, audio and video training data.",
    solved: "Bad labels make bad models. I flagged ambiguous cases and inconsistent labels so they could be fixed before training.",
    links: [["Experience", "#experience"]] },

  { kind: "skill", name: "Python", where: "Used in Proctor, Code Judge, the solvers and client benchmark work",
    what: "My main language: graders, numerical solvers, back ends and test suites.",
    solved: "Where it mattered most: writing graders that give the same verdict every time, and sandboxing code written by someone else.",
    links: [["Projects", "#proctor"]] },
  { kind: "skill", name: "Java", where: "Used in Gatehouse and my college projects",
    what: "Java 21 with Spring Boot: web servers, token signing with the JDK's own cryptography, and a reverse proxy on virtual threads.",
    solved: "Gatehouse implements the sign-in protocols by hand, so I can explain every check a token passes.",
    links: [["Gatehouse", "#gatehouse"]] },
  { kind: "skill", name: "SQL", where: "SQLite, H2 and MySQL",
    what: "Schema design, queries and transactions.",
    solved: "In Code Judge the job queue lives in the database, and a job is claimed in one statement so two workers can never take the same one.",
    links: [["Code Judge", "#judge"]] },
  { kind: "skill", name: "AI evaluation", where: "Turing, Mercor, Outlier and Proctor",
    what: "Designing tasks that test what an AI model can really do, and graders that cannot be fooled.",
    solved: "The hard part is trust: is the task fair, is the grader right, is the result more than luck? That question runs through all my work.",
    links: [["How my graders work", "#grader"]] },
  { kind: "skill", name: "Testing", where: "pytest, JUnit, fuzz testing",
    what: "Tests that attack the code: malformed input, races, forged data and deliberately wrong submissions.",
    solved: "In Gatehouse I switched off five security checks one at a time to confirm the tests caught each one.",
    links: [["Gatehouse", "#gatehouse"]] },
  { kind: "skill", name: "Docker", where: "Code Judge and benchmark work",
    what: "Containers for running untrusted code and for building reproducible environments.",
    solved: "Each submission in Code Judge runs with no network, a read-only file system and memory limits.",
    links: [["Code Judge", "#judge"]] },
  { kind: "skill", name: "Three.js", where: "This website and wave-lab",
    what: "Real-time 3D in the browser, with my own GLSL shaders.",
    solved: "The road you just walked, and the solver scenes further down, are drawn live from code and data.",
    links: [["Solvers", "#projects"]] },
  { kind: "skill", name: "NumPy / SciPy", where: "heatfv, odekit, fem-poisson",
    what: "Numerical methods: finite volumes, finite elements and ODE solvers.",
    solved: "Every solver is checked against an exact answer and the accuracy the theory predicts.",
    links: [["Solvers", "#projects"]] },
  { kind: "skill", name: "Web back ends", where: "FastAPI and Spring Boot",
    what: "REST APIs, token sign-in with roles, job queues and rate limiting.",
    solved: "Code Judge and Proctor are FastAPI; Gatehouse is Spring Boot. Each ships with its own explainer site.",
    links: [["Case studies", "portfolio.html"]] },
];

// The stops along the road, as fractions of the scroll and positions on the road.
const STOPS = [
  { at: 0.00, x: 0 }, { at: 0.10, x: 27 }, { at: 0.21, x: 62 }, { at: 0.32, x: 94 }, { at: 0.42, x: 124 },
  { at: 0.55, x: 172 }, { at: 0.66, x: 216 }, { at: 0.77, x: 248 }, { at: 0.88, x: 284 }, { at: 1.00, x: 284 },
];
const CHAPTER_ENDS = [0.15, 0.26, 0.37, 0.46, 0.60, 0.71, 0.82, 1.01];
const RAIL = [0.10, 0.21, 0.32, 0.42, 0.52, 0.66, 0.77, 0.97];
const HUB_X = 284;
// One small palette for everything: jade and deep green, cream, gold, and coral for him.
const PAPER = 0xf4ecd8, WHITE = 0xfffaf0, SHADE = 0xdccfb4, INK = 0x0b1f1a, CORAL = 0xff6f4e, YELLOW = 0xffc533, SKIN = 0xe6b08a;
const JADE = 0x0a211c, NIGHT = 0x071713, CURTAIN = 0x8f2f22, MINT = 0x9fd8c4;
// every place is dark, like the rest of the site; only the tint of the air changes
const SKIES = [JADE, 0x0b2a2b, 0x0d1620, 0x1c1d0e, 0x20160f, 0x0a2420, NIGHT, JADE];

function start(humans) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch (err) {
    console.warn("3D journey unavailable", err);
    return false;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(JADE);
  scene.fog = new THREE.Fog(JADE, 26, 78);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 220);

  // one light that travels with him, so his shadow always falls the same way, like a studio model
  const sun = new THREE.DirectionalLight(0xffffff, 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 20, bottom: -12, near: 1, far: 60 });
  sun.shadow.bias = -0.0015;
  sun.shadow.radius = 5;
  const back = new THREE.DirectionalLight(MINT, 2.2);   // a cool light from behind picks out every figure's edge
  scene.add(sun, sun.target, back, back.target, new THREE.HemisphereLight(0xffffff, 0x3d6457, 1.5));

  // ---- everything is drawn as a model on a screen: a dim solid with a lit rim, and its edges traced in light
  const TONES = new Map([[WHITE, MINT], [PAPER, MINT], [SHADE, MINT], [0xd9d9d6, 0xcfe8de], [INK, 0x2f6657], [0x0d2620, 0x1c4a3f]]);
  const glowing = new Map(), traced = new Map();
  function holo(hex, base) {
    const key = hex + ":" + base;
    if (!glowing.has(key)) glowing.set(key, new THREE.ShaderMaterial({
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uColor: { value: new THREE.Color(hex) }, uBase: { value: base } }]),
      vertexShader: `varying vec3 vN; varying vec3 vV;
        #include <common>
        #include <fog_pars_vertex>
        void main() { vN = normalize(normalMatrix * normal); vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mvPosition.xyz);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform vec3 uColor; uniform float uBase; varying vec3 vN; varying vec3 vV;
        #include <common>
        #include <fog_pars_fragment>
        void main() { float facing = abs(dot(normalize(vN), normalize(vV))); float rim = pow(1.0 - facing, 2.4);
          float lit = 0.72 + 0.28 * normalize(vN).y;
          gl_FragColor = vec4(uColor * (uBase * lit + rim * (1.15 - uBase * 0.85)) + vec3(rim * uBase * 0.12), 1.0);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    }));
    return glowing.get(key);
  }
  /** A material for a thing in the scene. People are solid; buildings are dim with a lit rim. */
  const toon = (color, { solid = false } = {}) => {
    const hex = TONES.get(color) ?? color;
    const accent = color === YELLOW || color === CORAL;
    const m = holo(hex, solid ? 0.98 : accent ? 0.62 : 0.1);
    m.userData.line = solid ? null : hex;
    return m;
  };
  const flat = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });
  function shape(geometry, material, { parent = scene, at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1] } = {}) {
    const lineColor = material.userData.line;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...at); mesh.rotation.set(...turn); mesh.scale.set(...size);
    if (lineColor != null) {
      if (!traced.has(lineColor)) traced.set(lineColor, new THREE.LineBasicMaterial({ color: lineColor, transparent: true, opacity: 0.8 }));
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 35), traced.get(lineColor)));
    }
    if (parent === scene) mesh.userData.cx = at[0];   // remembered, so only what is near him gets drawn
    parent.add(mesh);
    return mesh;
  }
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (r1, r2, h, n = 16) => new THREE.CylinderGeometry(r1, r2, h, n);
  const ball = (r, n = 20) => new THREE.SphereGeometry(r, n, Math.max(8, n - 4));
  const cone = (r, h, n = 12) => new THREE.ConeGeometry(r, h, n);
  const css = (hex) => "#" + hex.toString(16).padStart(6, "0");

  /** Text painted onto a board, for signs. */
  function sign(text, { w = 4, h = 1, color = PAPER, back = INK, edge = null, sizePx = 60, serif = false, clear = false } = {}) {
    const c = document.createElement("canvas");
    c.width = 640; c.height = Math.round(640 * h / w);
    const g = c.getContext("2d");
    if (!clear && back !== YELLOW) { back = 0x0c2a24; if (color === INK) color = PAPER; if (edge === null || edge === INK) edge = 0x5fa593; }   // boards are dark screens; gold ones are kept for what matters
    if (!clear) { g.fillStyle = css(back); g.fillRect(0, 0, c.width, c.height); }
    if (edge !== null) { g.strokeStyle = css(edge); g.lineWidth = 10; g.strokeRect(5, 5, c.width - 10, c.height - 10); }
    g.fillStyle = css(color); g.textAlign = "center"; g.textBaseline = "middle";
    const lines = text.split("\n");
    let px = sizePx;
    const font = () => { g.font = serif ? `600 ${px}px Sora, system-ui, sans-serif` : `700 ${px}px "Hanken Grotesk", system-ui, sans-serif`; };
    font();
    while (px > 16 && Math.max(...lines.map((l) => g.measureText(l).width)) > c.width - 56) { px -= 3; font(); }
    lines.forEach((l, i) => g.fillText(l, c.width / 2, c.height / 2 + (i - (lines.length - 1) / 2) * px * 1.16 + px * 0.04));
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), flat(0xffffff, { map: texture, transparent: clear }));
  }
  const place = (mesh, x, y, z, parent = scene) => { mesh.position.set(x, y, z); if (parent === scene) mesh.userData.cx = x; parent.add(mesh); return mesh; };

  // ---- the ground is a measured grid, with the road marked on it
  const ground = new THREE.Mesh(box(420, 0.4, 90), flat(JADE)); ground.position.set(140, -0.21, -10); scene.add(ground);
  const grid = new THREE.GridHelper(440, 220, 0x2f6657, 0x17443a); grid.position.set(140, 0, -10); scene.add(grid);
  const road = new THREE.Mesh(box(420, 0.02, 5.2), flat(JADE)); road.position.set(140, 0.01, 0); scene.add(road);
  for (const z of [-2.6, 2.6]) { const kerb = new THREE.Mesh(box(420, 0.02, 0.05), flat(YELLOW, { transparent: true, opacity: 0.55 })); kerb.position.set(140, 0.03, z); scene.add(kerb); }
  const dashes = new THREE.InstancedMesh(box(1.5, 0.02, 0.1), flat(PAPER, { transparent: true, opacity: 0.45 }), 72);
  { const m = new THREE.Matrix4(); for (let i = 0; i < 72; i++) { m.setPosition(8 + i * 4, 0.04, 0); dashes.setMatrixAt(i, m); } scene.add(dashes); }

  const tree = (x, z, s = 1) => {
    shape(cyl(0.12 * s, 0.16 * s, 1.5 * s, 8), toon(INK), { line: 0, at: [x, 0.75 * s, z] });
    shape(cone(1.2 * s, 2.5 * s, 14), toon(WHITE), { at: [x, 2.6 * s, z] });
    shape(cone(0.9 * s, 1.9 * s, 14), toon(WHITE), { at: [x, 3.8 * s, z] });
  };
  const windows = (x, y, z, cols, rows, gap = 1.3, color = SHADE) => {
    const pane = new THREE.PlaneGeometry(0.6, 0.86), glass = flat(YELLOW, { transparent: true, opacity: 0.38 });   // lit windows
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) place(new THREE.Mesh(pane, glass), x + (i - (cols - 1) / 2) * gap, y + j * 1.5, z);
  };

  /** A person, with an adult's proportions and no cartoon face. The light version is for crowds. */
  function makePerson({ top = 0x7fb8a6, legs = 0x2f5a50, hairColor = 0x14100e, light = false, parent = scene } = {}) {
    const root = new THREE.Group(), body = new THREE.Group();
    root.add(body); parent.add(root); root.scale.setScalar(0.88);
    const skin = toon(SKIN, { solid: true }), cloth = toon(top, { solid: true }), trousers = toon(legs, { solid: true }), hair = toon(hairColor, { solid: true });
    const limb = (x, y, material, length, radius) => {
      const pivot = new THREE.Group(); pivot.position.set(x, y, 0); body.add(pivot);
      shape(new THREE.CapsuleGeometry(radius, length, 4, 12), material, { parent: pivot, at: [0, -length / 2 - radius * 0.3, 0] });
      return pivot;
    };
    const legL = limb(-0.16, 1.55, trousers, 1.18, 0.125), legR = limb(0.16, 1.55, trousers, 1.18, 0.125);
    if (!light) for (const leg of [legL, legR]) shape(new THREE.CapsuleGeometry(0.1, 0.24, 4, 10), toon(0xe9e4d6, { solid: true }), { parent: leg, at: [0, -1.4, 0.1], turn: [Math.PI / 2, 0, 0] });
    shape(new THREE.CapsuleGeometry(0.29, 0.6, 4, 14), cloth, { parent: body, at: [0, 2.14, 0], size: [1.08, 1, 0.66] });
    shape(new THREE.CapsuleGeometry(0.24, 0.12, 4, 12), trousers, { parent: body, at: [0, 1.62, 0], size: [1.15, 1, 0.7] });
    const armL = limb(-0.43, 2.6, cloth, 0.92, 0.088), armR = limb(0.43, 2.6, cloth, 0.92, 0.088);
    if (!light) for (const arm of [armL, armR]) shape(ball(0.095, 12), skin, { parent: arm, at: [0, -1.12, 0] });
    shape(cyl(0.085, 0.1, 0.16, 12), skin, { parent: body, at: [0, 2.82, 0] });
    const head = new THREE.Group(); head.position.y = 3.14; body.add(head);
    shape(ball(0.255, 24), skin, { parent: head, size: [0.94, 1.14, 1] });
    shape(new THREE.SphereGeometry(0.27, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), hair, { parent: head, at: [0, 0.045, -0.02], size: [0.98, 1.12, 1.06] });
    const mouth = new THREE.Object3D();   // no drawn face; kept so the animation code has one shape for everybody
    return { root, body, legL, legR, armL, armR, head, eyes: [], mouth, hair };
  }
  const sit = (p) => { p.legL.rotation.x = p.legR.rotation.x = -1.5; p.body.position.y = -0.78; };
  // Everyone with a part to play is the motion-captured model. `pose` runs after the clip, to bend it.
  const cast = [];
  // what people wear. `top` is a shirt or a jacket; with `shirt` it is a jacket worn open over one.
  const SKINS = [0xc68a5e, 0xb9784e, 0xd49a70, 0xa9683f];
  const casual = (top, i = 0, extra = {}) => ({ top, sleeves: "short", trousers: [0x2b3f5c, 0x33363d, 0x3d4a3f][i % 3], shoes: 0xe9e4d6, skin: SKINS[i % 4], hair: 0x14100e, ...extra });
  const formal = (top, i = 0, extra = {}) => ({ top, shirt: 0xf1ede2, trousers: 0x1f2933, shoes: 0x2a1f1a, skin: SKINS[i % 4], hair: 0x14100e, ...extra });
  const STUDENT = casual(0xe0a526, 0, { beard: true }), PROFESSIONAL = formal(0x5d6b55, 0, { beard: true });
  function actor({ outfit, height = 2.95 }, x, z, turn, pose = null, clip = "idle") {
    const h = humans.spawn({ outfit, height });
    h.root.position.set(x, 0, z); h.root.rotation.y = turn;
    h.actions.idle.setEffectiveWeight(clip === "idle" ? 1 : 0); h.actions[clip].setEffectiveWeight(1);
    h.mixer.setTime(Math.random() * 3);
    h.root.userData.cx = x;
    scene.add(h.root);
    cast.push({ h, x, pose, fx: Math.sin(turn), fz: Math.cos(turn) });
    return h;
  }
  /** Seated: thighs forward, shins down, forearms on the desk. (fx, fz) is the way the person faces. */
  function seated(h, fx, fz, amount = 1) {
    for (const side of ["Left", "Right"]) {
      h.aim(side + "UpLeg", fx, -0.06, fz, amount); h.aim(side + "Leg", fx * 0.08, -1, fz * 0.08, amount);
      h.aim(side + "Arm", fx * 0.55, -0.8, fz * 0.55, amount); h.aim(side + "ForeArm", fx, -0.12, fz, amount);
    }
    h.body.position.y = -0.98 * amount;
  }
  const TOPS = [0x7fb8a6, 0x5f9c8a, 0x9fd8c4, 0x4b8272];
  /** Someone standing in the background. */
  const stander = (x, z, i = 0, turn = 0, s = 0.9) => {
    const p = makePerson({ top: TOPS[i % 4], light: true });
    p.root.position.set(x, 0, z); p.root.rotation.y = turn; p.root.scale.setScalar(s * 0.9); p.root.userData.cx = x;
    return p;
  };
  const desk = (x, z, w = 3, d = 1.3) => {
    shape(box(w, 0.12, d), toon(WHITE), { at: [x, 1.2, z] });
    for (const dx of [-w / 2 + 0.12, w / 2 - 0.12]) shape(box(0.1, 1.2, d - 0.2), toon(WHITE), { at: [x + dx, 0.6, z], line: 0.03 });
  };
  const seat = (x, z) => shape(box(0.9, 0.62, 0.9), toon(SHADE), { at: [x, 0.31, z], line: 0.03 });
  /** An open laptop on a desk, facing +x or +z. */
  const openLaptop = (x, y, z, sideways = false, screen = CORAL) => {
    const g = new THREE.Group();
    shape(box(0.9, 0.05, 0.6), toon(0xd9d9d6), { parent: g, line: 0.02 });
    shape(box(0.9, 0.6, 0.04), toon(0xd9d9d6), { parent: g, at: [0, 0.31, -0.3], turn: [-0.2, 0, 0], line: 0.02 });
    place(new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5), flat(screen)), 0, 0.32, -0.27, g).rotation.x = -0.2;
    g.position.set(x, y, z); if (sideways) g.rotation.y = -Math.PI / 2;
    scene.add(g);
    return g;
  };

  // ---- 0. the doors. The road begins shut; scrolling opens it onto the university.
  const leaves = [];
  {
    const gx = 13;
    for (const z of [-3.15, 3.15]) shape(box(0.9, 7.6, 0.9), toon(WHITE), { at: [gx, 3.8, z] });
    shape(box(1, 1.5, 7.2), toon(WHITE), { at: [gx, 7.35, 0] });
    for (const z of [-10.7, 10.7]) shape(box(0.5, 5.2, 14.2), toon(WHITE), { at: [gx, 2.6, z] });
    place(sign("KL UNIVERSITY", { w: 6.2, h: 0.95, sizePx: 84, edge: YELLOW }), gx - 0.52, 7.35, 0).rotation.y = -Math.PI / 2;
    const glow = place(new THREE.Mesh(new THREE.PlaneGeometry(5.4, 6.4), flat(YELLOW, { transparent: true, opacity: 0.22, side: THREE.DoubleSide })), gx + 0.5, 3.2, 0);
    glow.rotation.y = -Math.PI / 2;
    for (const side of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(gx, 0, side * 2.7); hinge.userData.cx = gx;
      shape(box(0.2, 6.5, 2.7), toon(INK), { parent: hinge, at: [0, 3.25, -side * 1.35] });
      for (const y of [1.3, 3.25, 5.2]) shape(box(0.06, 1.5, 2.1), toon(WHITE), { parent: hinge, at: [-0.14, y, -side * 1.35] });
      shape(box(0.1, 0.9, 0.12), toon(YELLOW), { parent: hinge, at: [-0.2, 3.2, -side * 2.42] });
      scene.add(hinge); leaves.push({ hinge, side });
    }
  }

  // ---- 1. the university
  {
    const ux = 31;
    shape(box(16, 7.2, 5), toon(WHITE), { at: [ux, 3.6, -9.5] });
    shape(box(16.8, 0.5, 5.6), toon(CORAL), { at: [ux, 7.45, -9.5] });
    shape(box(4.6, 2.4, 5.2), toon(WHITE), { at: [ux, 8.9, -9.5] });
    shape(box(5.2, 0.4, 5.8), toon(CORAL), { at: [ux, 10.3, -9.5] });
    windows(ux, 1.7, -6.97, 10, 4);
    shape(box(2.2, 3, 0.3), toon(INK), { line: 0, at: [ux, 1.5, -6.9] });
    for (const dx of [-3.4, 3.4]) shape(box(0.7, 4.6, 0.7), toon(WHITE), { at: [ux + dx, 2.3, -3.2] });
    shape(box(8.2, 1.2, 0.8), toon(WHITE), { at: [ux, 5.2, -3.2] });
    place(sign("KL UNIVERSITY", { w: 7, h: 0.9, sizePx: 86 }), ux, 5.2, -2.78);
    shape(cyl(0.05, 0.05, 6.4, 8), toon(INK), { line: 0, at: [ux - 6.4, 3.2, -3.4] });
    shape(box(1.5, 0.9, 0.04), toon(YELLOW), { at: [ux - 5.62, 5.9, -3.4], line: 0.03 });
    place(sign("B.TECH\nCOMPUTER SCIENCE AND ENGINEERING\n2022 to 2026", { w: 4.4, h: 1.5, back: WHITE, color: INK, edge: INK, sizePx: 46 }), ux + 7.6, 2.3, -3);
    shape(cyl(0.06, 0.06, 1.6, 6), toon(INK), { line: 0, at: [ux + 7.6, 0.8, -3] });
    [[-10.5, -6, 1.1], [-13.5, -9, 1.35], [11.5, -7.5, 1.25], [14.5, -5, 1], [-8.4, -3.8, 0.8]].forEach(([dx, z, s]) => tree(ux + dx, z, s));
    stander(ux - 2.2, -2.3, 1, 0.7); stander(ux - 1.3, -2.7, 2, -0.5); stander(ux + 4.6, -4.4, 0, 2.6); stander(ux + 5.5, -4.2, 3, -2.4);
  }

  // ---- 2. classes and friends: a classroom with one wall taken away
  let myDeskLaptop;
  {
    const cx = 62;
    shape(box(17, 6.4, 0.4), toon(WHITE), { at: [cx, 3.2, -7.2] });
    shape(box(0.4, 6.4, 6.4), toon(WHITE), { at: [cx + 8.5, 3.2, -4.2] });
    shape(box(17.4, 0.12, 6.6), toon(SHADE), { line: 0, at: [cx, 0.08, -4.1], shadow: false });
    // the board is on the end wall, so the class is seen from the side
    shape(box(0.12, 2.9, 5), toon(INK), { at: [cx + 8.24, 3.5, -4.2] });
    const board = sign("DATA STRUCTURES  ·  DBMS\nOPERATING SYSTEMS  ·  NETWORKS\nPYTHON  ·  JAVA  ·  SQL", { w: 4.7, h: 2.6, back: INK, color: WHITE, sizePx: 44, serif: true });
    place(board, cx + 8.17, 3.5, -4.2).rotation.y = -Math.PI / 2;
    actor({ outfit: { top: 0xdfe7e2, trousers: 0x1f2933, shoes: 0x2a1f1a, skin: SKINS[1], hair: 0x3a3632 } }, cx + 6.6, -2.2, -Math.PI / 2 - 0.6, (h) => { h.aim("RightArm", 1, 0.45, -0.5, 1); h.aim("RightForeArm", 1, 0.7, -0.3, 1); });
    windows(cx - 3, 3.1, -6.98, 3, 1, 3.4, CORAL);
    place(sign("CSE  ·  SECTION", { w: 2.6, h: 0.5, back: WHITE, color: INK, edge: INK, sizePx: 70 }), cx + 4.4, 5.4, -6.98);
    // two rows of desks; he takes the empty seat in the front row
    [[-0.2, -2.4], [-3.2, -2.4], [-6.2, -2.4], [-0.2, -5], [-3.2, -5], [-6.2, -5]].forEach(([dx, z], i) => {
      desk(cx + dx + 1.05, z, 1.1, 1.9);
      seat(cx + dx, z);
      if (i === 0) { myDeskLaptop = openLaptop(cx + dx + 1.05, 1.29, z, true); return; }
      const turned = i === 1 ? 0.8 : i === 3 ? 0.5 : 0;   // two of them are turned to talk to him
      actor({ outfit: casual([0x3f8f7c, 0xd9dfd8, 0x4a6fa5, 0xb5533c, 0x6a7f4f][i - 1], i, i % 2 ? {} : { style: "bun" }) }, cx + dx, z, Math.PI / 2, (h) => { seated(h, 1, 0); if (turned) h.bones.Neck.rotateY(turned); });
      shape(box(0.5, 0.05, 0.7), toon(i % 2 ? CORAL : WHITE), { at: [cx + dx + 1.05, 1.29, z], line: 0.02 });
    });
    tree(cx - 11, -6, 1.2); tree(cx + 11.5, -6.5, 1.1);
  }

  // ---- 3. the stage: singing and song writing
  const notes = [], audience = [];
  let spots;
  {
    const sx = 94;
    shape(cyl(5.4, 5.7, 1, 40), toon(WHITE), { at: [sx, 0.5, -1.2] });
    shape(box(13, 9, 0.5), toon(CURTAIN), { at: [sx, 5.2, -7], line: 0 });
    place(sign("Singing & song writing", { w: 8.6, h: 1.4, back: CURTAIN, color: WHITE, sizePx: 76, serif: true }), sx, 8.3, -6.7);
    shape(box(13.6, 0.4, 0.4), toon(INK), { line: 0, at: [sx, 9.9, -4.5] });
    for (const dx of [-6.6, 6.6]) shape(cyl(0.13, 0.13, 10, 8), toon(INK), { line: 0, at: [sx + dx, 5, -4.5] });
    spots = new THREE.Group();
    [-4, 0, 4].forEach((dx) => {
      shape(cyl(0.3, 0.46, 0.8, 12), toon(INK), { parent: spots, at: [sx + dx, 9.4, -4.3], turn: [0.5, 0, 0], line: 0 });
      const beam = new THREE.Mesh(new THREE.ConeGeometry(2.3, 8.6, 28, 1, true), flat(0xffffff, { transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
      beam.position.set(sx + dx * 0.6, 5.2, -2.4); beam.rotation.x = 0.24;
      spots.add(beam);
    });
    scene.add(spots);
    shape(cyl(0.04, 0.04, 2.9, 6), toon(INK), { line: 0, at: [sx - 1.1, 2.45, -0.5] });
    shape(cyl(0.45, 0.45, 0.06, 16), toon(INK), { line: 0, at: [sx - 1.1, 1.04, -0.5] });
    [[-3.9, "FIRST PRIZE\nSONG WRITING"], [3.9, "FIRST PRIZE\nSINGING"]].forEach(([dx, text]) => {
      shape(box(1, 0.4, 1), toon(INK), { at: [sx + dx, 1.2, -2.4], line: 0 });
      shape(cyl(0.12, 0.3, 0.5, 14), toon(YELLOW), { at: [sx + dx, 1.65, -2.4] });
      shape(cyl(0.4, 0.2, 0.74, 16), toon(YELLOW), { at: [sx + dx, 2.26, -2.4] });
      place(sign(text, { w: 3.1, h: 1.1, back: YELLOW, color: INK, sizePx: 72 }), sx + dx, 3.7, -2.4);
    });
    for (let i = 0; i < 14; i++) {
      const note = sign(i % 2 ? "♪" : "♫", { w: 0.8, h: 0.8, clear: true, color: i % 3 ? WHITE : YELLOW, sizePx: 380 });
      note.material.depthWrite = false;
      note.userData = { seed: i * 1.7, x: sx - 0.4 + (i % 5 - 2) * 0.9 };
      scene.add(note); notes.push(note);
    }
    for (let i = 0; i < 9; i++) audience.push(stander(sx - 5 + i * 1.25, 4.3 + (i % 2) * 0.7, i, Math.PI, 0.82));
  }

  // ---- 4. the degree
  const caps = [];
  let father, mother;
  {
    const gx = 124;
    for (const dx of [-4.4, 4.4]) shape(cyl(0.32, 0.38, 6.6, 16), toon(WHITE), { at: [gx + dx, 3.3, -3.4] });
    shape(box(10.2, 1.5, 0.9), toon(WHITE), { at: [gx, 7.1, -3.4] });
    place(sign("CONVOCATION 2026", { w: 8.6, h: 1, sizePx: 84 }), gx, 7.1, -2.92);
    shape(box(9.2, 2.5, 0.2), toon(WHITE), { at: [gx, 4.2, -6.6] });
    place(sign("Bachelor of Technology\nFirst Class with Distinction", { w: 8.6, h: 2, back: WHITE, color: INK, sizePx: 58, serif: true }), gx, 4.2, -6.48);
    for (const dx of [-4.2, 4.2]) shape(cyl(0.07, 0.07, 3, 8), toon(INK), { line: 0, at: [gx + dx, 1.5, -6.6] });
    for (let i = 0; i < 12; i++) shape(box(0.5, 0.4, 0.04), toon([CORAL, YELLOW, INK][i % 3]), { line: 0, at: [gx - 4 + i * 0.73, 6 - Math.sin(i / 11 * Math.PI) * 0.5, -3.3], turn: [0, 0, i % 2 ? 0.2 : -0.2] });
    [[-9, -6, 1.3], [9.5, -7.5, 1.4], [13, -4.4, 1]].forEach(([dx, z, s]) => tree(gx + dx, z, s));
    for (let i = 0; i < 7; i++) stander(gx - 4.5 + i * 1.5, -4.8 - (i % 2) * 0.6, 3, 0.2 - i * 0.07, 0.86);
    // my father in a suit and my mother in a saree, one on each side
    father = actor({ outfit: formal(0x26364a, 1, { tie: 0xc9442a, trousers: 0x26364a, hair: 0x8a8a86 }), height: 3.0 }, gx - 2.4, -1.4, 0.4);
    mother = actor({ outfit: { top: 0xe0a526, sleeves: "short", trousers: 0xc23a52, shoes: 0xc23a52, skin: SKINS[2], hair: 0x14100e, style: "bun", bindi: true }, height: 2.72 }, gx + 2.4, -1.4, -0.4);
    const silk = new THREE.MeshStandardMaterial({ color: 0xc23a52, roughness: 0.55, metalness: 0.1 }), zari = new THREE.MeshStandardMaterial({ color: YELLOW, roughness: 0.4, metalness: 0.5 });
    const drape = new THREE.Group(); mother.body.add(drape);
    place(new THREE.Mesh(cyl(0.3, 0.52, 1.62, 32), silk), 0, 0.84, 0, drape).scale.z = 0.8;
    place(new THREE.Mesh(cyl(0.525, 0.53, 0.1, 32), zari), 0, 0.07, 0, drape).scale.z = 0.8;
    const pallu = place(new THREE.Mesh(box(0.92, 0.2, 0.46), silk), 0.02, 2.02, 0.02, drape); pallu.rotation.z = 0.74;
    const edging = place(new THREE.Mesh(box(0.92, 0.045, 0.48), zari), -0.06, 2.12, 0.02, drape); edging.rotation.z = 0.74;
    place(new THREE.Mesh(box(0.22, 1.2, 0.05), silk), -0.3, 1.72, -0.2, drape);
    for (let i = 0; i < 10; i++) {
      const cap = new THREE.Group();
      shape(box(0.6, 0.06, 0.6), toon(INK), { parent: cap, line: 0 });
      shape(cyl(0.2, 0.22, 0.16, 10), toon(INK), { parent: cap, at: [0, -0.1, 0], line: 0 });
      shape(box(0.04, 0.3, 0.04), toon(YELLOW), { parent: cap, at: [0.28, -0.14, 0.28], line: 0 });
      cap.userData = { seed: i * 0.77, x: gx - 4.5 + i * 1.0 };
      scene.add(cap); caps.push(cap);
    }
  }

  // ---- 5. Hyderabad: the monument, the offices, the queues
  const rickshaw = new THREE.Group();
  {
    const hx = 173;
    const stone = toon(WHITE);
    shape(box(8, 6.6, 8), stone, { at: [hx, 3.3, -19] });
    shape(box(2.6, 4.4, 8.2), toon(SHADE), { line: 0, at: [hx, 2.2, -19] });
    shape(box(8.6, 0.7, 8.6), stone, { at: [hx, 7, -19] });
    shape(box(6.4, 1.6, 6.4), stone, { at: [hx, 8.1, -19] });
    for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) {
      shape(cyl(0.72, 0.84, 13, 12), stone, { at: [hx + dx, 6.5, -19 + dz] });
      shape(cyl(1.05, 1.05, 0.3, 12), stone, { at: [hx + dx, 9.3, -19 + dz] });
      shape(cyl(1.0, 1.0, 0.3, 12), stone, { at: [hx + dx, 11.4, -19 + dz] });
      shape(ball(0.9, 14), stone, { at: [hx + dx, 13.4, -19 + dz], size: [1, 1.25, 1] });
      shape(cone(0.16, 1, 6), toon(YELLOW), { at: [hx + dx, 14.9, -19 + dz], line: 0.02 });
    }
    const boards = ["WALK-IN\nINTERVIEW", "3+ YEARS\nEXPERIENCE", "WE WILL\nCALL YOU", "NO\nVACANCY", "WALK-IN\nTODAY", "EXPERIENCE\nREQUIRED"];
    boards.forEach((text, i) => {
      const x = hx - 23 + i * 7.4 + (i >= 3 ? 9.6 : 0), tall = 5.2 + (i % 3) * 1.3;   // the gap leaves the monument in view
      shape(box(6.4, tall, 4), toon(i % 2 ? SHADE : WHITE), { at: [x, tall / 2, -6.2] });
      shape(box(6.6, 0.3, 4.2), toon(INK), { line: 0, at: [x, tall + 0.15, -6.2] });
      shape(box(1.5, 2.6, 0.2), toon(INK), { line: 0, at: [x - 1.2, 1.3, -4.14] });
      windows(x + 1.4, 2.2, -4.17, 2, Math.floor(tall / 2.4), 1.1, i % 2 ? WHITE : SHADE);
      const refusal = i === 1 || i === 3 || i === 5;
      place(sign(text, { w: 3.4, h: 1.5, back: refusal ? INK : YELLOW, color: refusal ? WHITE : INK, sizePx: 76 }), x - 0.2, 3.9, -4.1);
      const queue = 3 + (i * 2) % 4;   // everyone else who came for the same job
      for (let k = 0; k < queue; k++) stander(x - 1.2 + k * 0.78, -3.3 + (k % 2) * 0.24, i + k, Math.PI / 2 + 0.2, 0.82);
    });
    for (let i = 0; i < 5; i++) {
      const x = hx - 19.3 + i * 11.1;
      shape(cyl(0.05, 0.07, 4.6, 6), toon(INK), { line: 0, at: [x, 2.3, -2.9] });
      shape(ball(0.22, 12), toon(YELLOW), { at: [x, 4.7, -2.9], line: 0.025 });
    }
    shape(box(2.3, 1.1, 1.3), toon(YELLOW), { parent: rickshaw, at: [0, 0.95, 0] });
    shape(box(2.1, 0.9, 1.34), toon(INK), { parent: rickshaw, at: [0.05, 1.9, 0], line: 0 });
    shape(box(0.9, 0.5, 1.2), toon(YELLOW), { parent: rickshaw, at: [-1.4, 0.75, 0] });
    for (const [dx, dz] of [[-1.5, 0], [0.8, 0.6], [0.8, -0.6]]) shape(cyl(0.34, 0.34, 0.2, 16), toon(INK), { parent: rickshaw, at: [dx, 0.34, dz], turn: [Math.PI / 2, 0, 0], line: 0 });
    rickshaw.position.set(hx + 10, 0.02, 1.9);
    scene.add(rickshaw);
  }

  // ---- 6. Tao Digitals: labelling the data that models learn from
  const labelFrames = [];
  {
    const ox = 216;
    shape(box(14, 8.4, 0.5), toon(0x0d2620), { at: [ox, 4.2, -6.6], line: 0 });
    place(sign("TAO DIGITALS  ·  HYDERABAD", { w: 7.4, h: 0.8, back: YELLOW, color: INK, sizePx: 60 }), ox, 7.4, -6.3);
    place(sign("AI data annotation", { w: 6, h: 1, back: 0x0d2620, color: WHITE, sizePx: 80, serif: true }), ox, 6.3, -6.3);
    desk(ox - 0.4, -3.8, 4.6);
    shape(box(3.4, 2.1, 0.12), toon(WHITE), { at: [ox - 0.4, 2.65, -4.1] });
    shape(box(0.2, 0.5, 0.2), toon(WHITE), { at: [ox - 0.4, 1.5, -4.1], line: 0.02 });
    place(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.9), flat(INK)), ox - 0.4, 2.65, -4.03);
    // a picture on the screen, with the boxes an annotator draws round each thing in it
    [[-0.95, 0.2, 0.9, 0.9, YELLOW], [0.5, -0.25, 1.2, 0.7, WHITE], [0.95, 0.52, 0.6, 0.5, YELLOW]].forEach(([dx, dy, w, h, color], i) => {
      place(new THREE.Mesh(i === 1 ? new THREE.PlaneGeometry(w * 0.8, h * 0.8) : new THREE.CircleGeometry(h * 0.36, 20), flat(CORAL)), ox - 0.4 + dx, 2.65 + dy, -4.02);
      const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(w, h)), new THREE.LineBasicMaterial({ color }));
      frame.position.set(ox - 0.4 + dx, 2.65 + dy, -4.0);
      scene.add(frame); labelFrames.push(frame);
    });
    seat(ox - 0.4, -2.4);
    ["TEXT", "IMAGE", "AUDIO", "VIDEO"].forEach((text, i) =>
      place(sign(text, { w: 1.9, h: 0.6, back: 0x0d2620, color: WHITE, edge: i % 2 ? YELLOW : WHITE, sizePx: 110 }), ox - 4.8 + i * 3.2, 5, -6.3));
    actor({ outfit: formal(0x3d5a66, 2, { style: "bun" }) }, ox + 4.2, -3.4, -0.5);
    actor({ outfit: { top: 0xcfd8d2, trousers: 0x33363d, shoes: 0x2a1f1a, skin: SKINS[3], hair: 0x14100e } }, ox - 4.6, -3.2, 0.6, null, "agree");
  }

  // ---- 7. Turing, from home: a wall of tests
  let wall, wallColors;
  const WALL = { cols: 34, rows: 12 };
  {
    const ax = 248;
    shape(box(20, 9.6, 0.5), toon(0x0d2620), { at: [ax, 5, -6.4], line: 0 });
    wall = new THREE.InstancedMesh(new THREE.CircleGeometry(0.15, 12), flat(0xffffff), WALL.cols * WALL.rows);
    const m = new THREE.Matrix4();
    for (let i = 0; i < WALL.cols; i++) for (let j = 0; j < WALL.rows; j++) {
      m.setPosition(ax - 9 + i * 0.545, 1.3 + j * 0.62, -6.12);
      wall.setMatrixAt(i * WALL.rows + j, m);
    }
    wallColors = new Float32Array(WALL.cols * WALL.rows * 3);
    wall.instanceColor = new THREE.InstancedBufferAttribute(wallColors, 3);
    scene.add(wall);
    place(sign("AI evaluation  ·  model testing  ·  scientific computing", { w: 12, h: 0.9, back: 0x0d2620, color: WHITE, sizePx: 50, serif: true }), ax, 9.2, -6.1);
    ["TURING  ·  REMOTE", "MERCOR", "OUTLIER"].forEach((text, i) =>
      place(sign(text, { w: [4.6, 2.6, 2.6][i], h: 0.7, back: i ? WHITE : YELLOW, color: INK, sizePx: 76 }), ax + [-6, -1.6, 1.6][i], 0.62, -5.3).rotation.x = -0.3);
    desk(ax + 7, -2.6, 2.8);
    openLaptop(ax + 7, 1.29, -2.5, false, YELLOW);
    shape(cyl(0.16, 0.14, 0.3, 12), toon(WHITE), { at: [ax + 8, 1.42, -2.4], line: 0.02 });
    seat(ax + 7, -1.3);
  }

  // ---- 8. the last stage, full of ideas
  const rings = new THREE.Group(), ideas = [];
  {
    shape(cyl(3.1, 3.4, 0.5, 56), toon(WHITE), { at: [HUB_X, 0.25, 0] });
    shape(cyl(2.6, 2.6, 0.04, 56), flat(CORAL), { line: 0, at: [HUB_X, 0.52, 0], shadow: false });
    shape(cyl(2.45, 2.45, 0.05, 56), toon(WHITE), { line: 0, at: [HUB_X, 0.53, 0], shadow: false });
    [[3.9, MINT, 0.9], [5.1, YELLOW, 0.8], [6.3, MINT, 0.35]].forEach(([r, color, opacity]) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.016, 6, 120), flat(color, { transparent: true, opacity }));
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.2;
      rings.add(ring);
    });
    rings.position.set(HUB_X, 0, 0);
    scene.add(rings);
    for (let i = 0; i < 9; i++) {
      const idea = new THREE.Group();
      shape(ball(0.22, 16), toon(YELLOW), { parent: idea, line: 0.025, shadow: false });
      shape(cyl(0.1, 0.08, 0.14, 10), toon(INK), { parent: idea, at: [0, -0.26, 0], line: 0, shadow: false });
      for (let k = 0; k < 5; k++) {
        const a = -0.9 + k * 0.45 + Math.PI / 2;
        shape(box(0.03, 0.16, 0.03), flat(YELLOW), { parent: idea, at: [Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0], turn: [0, 0, a - Math.PI / 2], line: 0, shadow: false });
      }
      idea.userData = { a: (i / 9) * Math.PI * 2, r: 2.4 + (i % 3) * 1.6, y: 5.5 + (i % 4) * 0.7, seed: i * 1.3 };
      scene.add(idea); ideas.push(idea);
    }
  }

  // ---- the person: the only one in gold, so he is always easy to find
  const me = humans.spawn({ outfit: STUDENT });
  let suited = false;   // a T-shirt through college; a jacket from the day he starts looking for work
  scene.add(me.root);
  const { root: person, body } = me;
  me.actions.walk.setEffectiveWeight(0); me.actions.walk.timeScale = 0;
  // what he carries changes along the road; each thing follows one of his bones
  const solid = (color, metal = 0.2) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: metal });
  const prop = () => { const g = new THREE.Group(); scene.add(g); return g; };
  const backpack = prop();
  place(new THREE.Mesh(box(0.56, 0.74, 0.26), solid(0x33475c)), 0, 0, 0, backpack);
  place(new THREE.Mesh(box(0.4, 0.26, 0.06), solid(0x1f2c3a)), 0, -0.14, -0.15, backpack);
  const laptop = prop();
  place(new THREE.Mesh(box(0.035, 0.5, 0.72), solid(0xd9d9d6, 0.7)), 0, 0, 0, laptop);
  {
    // the mark on the lid, drawn here: an apple shape with a leaf
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = "#fffaf0";
    g.beginPath(); g.arc(50, 76, 30, 0, 7); g.arc(78, 76, 30, 0, 7); g.fill();
    g.beginPath(); g.ellipse(72, 30, 8, 17, 0.7, 0, 7); g.fill();
    g.globalCompositeOperation = "destination-out";
    g.beginPath(); g.arc(112, 68, 17, 0, 7); g.fill();
    for (const side of [-1, 1]) {
      const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.17), flat(0xffffff, { map: new THREE.CanvasTexture(c), transparent: true }));
      logo.position.set(side * 0.02, 0, 0); logo.rotation.y = side * Math.PI / 2;
      laptop.add(logo);
    }
  }
  const mic = prop();
  place(new THREE.Mesh(cyl(0.03, 0.03, 0.3, 8), solid(0x1f2c3a)), 0, 0, 0, mic);
  place(new THREE.Mesh(ball(0.07, 12), solid(0xcfe8de, 0.8)), 0, 0.2, 0, mic);
  const folder = prop();
  place(new THREE.Mesh(box(0.05, 0.48, 0.36), solid(0xf4ecd8)), 0, 0, 0, folder);
  const gradCap = prop();
  place(new THREE.Mesh(box(0.7, 0.045, 0.7), solid(0x1f2c3a)), 0, 0.1, 0, gradCap);
  place(new THREE.Mesh(cyl(0.24, 0.27, 0.16, 16), solid(0x1f2c3a)), 0, 0.02, 0, gradCap);
  place(new THREE.Mesh(box(0.03, 0.3, 0.03), solid(CORAL)), 0.33, -0.04, 0.33, gradCap);
  const scroll = prop();
  place(new THREE.Mesh(cyl(0.05, 0.05, 0.46, 10), solid(0xf4ecd8)), 0, 0, 0, scroll).rotation.z = 0.5;
  const headset = prop();
  place(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 6, 22, Math.PI), solid(0xcfe8de, 0.7)), 0, 0, 0, headset);
  for (const dx of [-0.29, 0.29]) place(new THREE.Mesh(cyl(0.09, 0.09, 0.07, 14), solid(CORAL)), dx, -0.04, 0, headset).rotation.z = Math.PI / 2;
  const hold = new THREE.Vector3();
  /** Put a carried thing where a bone is, turned the way he faces. */
  const carry = (thing, bone, yaw, up = 0, forward = 0) => {
    me.at(bone, hold);
    thing.position.set(hold.x + Math.sin(yaw) * forward, hold.y + up, hold.z + Math.cos(yaw) * forward);
    thing.rotation.y = yaw;
  };

  // ---- the same person again, standing beside the name at the foot of the page
  const standee = document.getElementById("standee");
  if (standee) {
    try {
      const view = new THREE.WebGLRenderer({ canvas: standee, antialias: true, alpha: true });
      view.setPixelRatio(Math.min(devicePixelRatio, 1.5));
      view.outputColorSpace = THREE.SRGBColorSpace;
      const room = new THREE.Scene(), lens = new THREE.PerspectiveCamera(30, 0.52, 0.1, 40);
      const key = new THREE.DirectionalLight(0xffffff, 2.1); key.position.set(-4, 7, 6);
      room.add(new THREE.HemisphereLight(0xffffff, 0xcfc6b2, 1.9), key);
      const twin = humans.spawn({ outfit: PROFESSIONAL });
      room.add(twin.root); room.add(new THREE.DirectionalLight(MINT, 1.6).translateX(4).translateY(3).translateZ(-5));
      twin.root.rotation.y = -0.38;
      lens.position.set(0, 1.6, 9.8); lens.lookAt(0, 1.5, 0);
      let live = false;
      const draw = (now) => {
        if (!live) return;
        requestAnimationFrame(draw);
        const w = standee.clientWidth, h = standee.clientHeight;
        if (standee.width !== Math.round(w * view.getPixelRatio())) { view.setSize(w, h, false); lens.aspect = w / Math.max(1, h); lens.updateProjectionMatrix(); }
        const t = now / 1000, hello = Math.max(0, Math.sin(t * 0.7)) ** 6;      // a wave every few seconds
        twin.mixer.update(Math.min(0.05, (now - (draw.last || now)) / 1000)); draw.last = now;
        const fx = Math.sin(-0.38), fz = Math.cos(-0.38);
        twin.aim("RightArm", -fz * 0.75, 0.6, fx * 0.75, hello); twin.aim("RightForeArm", -fz * (0.25 + 0.35 * Math.sin(t * 7)), 1, fx * 0.3, hello);
        view.render(room, lens);
      };
      new IntersectionObserver(([entry]) => { const was = live; live = entry.isIntersecting; if (live && !was) requestAnimationFrame(draw); }).observe(standee);
    } catch (err) { standee.remove(); }
  }

  // ---- state
  const size = () => {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = w < h ? 56 : 40;
    camera.updateProjectionMatrix();
  };
  size();
  addEventListener("resize", size);
  if ("ResizeObserver" in window) new ResizeObserver(size).observe(canvas);

  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);
  const clamp01 = (t) => Math.max(0, Math.min(1, t));
  const near = (x, centre, width) => clamp01(1 - Math.abs(x - centre) / width);
  const skyNow = new THREE.Color(), skyA = new THREE.Color(), skyB = new THREE.Color(), inkColor = new THREE.Color(INK), paperColor = new THREE.Color(WHITE);

  let gait = 0, footfall = 0, noteAt = 0, litBefore = 0, tick = 0;
  let progress = 0, shown = 0, spin = 0, dragging = false, held = null, lastX = 0, running = false, clock = 0, chapterNow = -1;
  const spinSpeed = 0.12;
  const chapters = [...section.querySelectorAll(".j-chapters li")];
  const dots = [...section.querySelectorAll(".j-rail button")];
  const title = section.querySelector(".j-title");
  const hub = section.querySelector(".j-hub");
  const panel = section.querySelector(".j-panel");
  const hint = section.querySelector(".j-hint");
  const LAST = chapters.length - 1;
  const hud = { place: section.querySelector(".j-hud b"), x: section.querySelector(".j-hud .hx"), done: section.querySelector(".j-hud .hd"), bar: section.querySelector(".j-bar i") };

  function measure() {
    const top = section.offsetTop, span = section.offsetHeight - innerHeight;
    progress = clamp01((scrollY - top) / Math.max(1, span));
  }
  addEventListener("scroll", measure, { passive: true });
  measure();
  shown = progress;

  function roadX(p) {
    for (let i = 1; i < STOPS.length; i++) {
      if (p <= STOPS[i].at) { const k = (p - STOPS[i - 1].at) / (STOPS[i].at - STOPS[i - 1].at); return lerp(STOPS[i - 1].x, STOPS[i].x, k * 0.6 + ease(k) * 0.4); }   // mostly even, slightly slower at each stop
    }
    return HUB_X;
  }

  // ---- hub nodes: real buttons, placed over the scene every frame
  const kinds = { project: 0, work: 1, skill: 2 };
  const buttons = NODES.map((node, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "j-node k-" + node.kind; b.textContent = node.name;
    b.addEventListener("click", () => open(i));
    hub.append(b);
    const group = NODES.filter((n) => n.kind === node.kind), index = group.indexOf(node);
    return { b, node, angle: (index / group.length) * Math.PI * 2 + kinds[node.kind] * 0.7,
      radius: [3.9, 5.1, 6.3][kinds[node.kind]], height: [2.5, 4.3, 0.9 + (index % 3) * 1.25][kinds[node.kind]], dir: kinds[node.kind] === 1 ? -1 : 1 };
  });
  const point = new THREE.Vector3();

  function open(i) {
    const node = NODES[i];
    held = i;
    panel.querySelector(".j-kind").textContent = { project: "Project", work: "Where I worked", skill: "Skill" }[node.kind];
    panel.querySelector("h3").textContent = node.name;
    panel.querySelector(".j-where").textContent = node.where;
    panel.querySelector(".j-what").textContent = node.what;
    panel.querySelector(".j-solved").textContent = node.solved;
    panel.querySelector(".j-links").replaceChildren(...node.links.map(([text, href]) => Object.assign(document.createElement("a"), { textContent: text, href })));
    panel.hidden = false;
    sfx.open();
    buttons.forEach(({ b }, k) => b.classList.toggle("on", k === i));
    panel.querySelector(".j-close").focus({ preventScroll: true });
  }
  function close() {
    if (held === null) return;
    const b = buttons[held].b;
    held = null; panel.hidden = true; sfx.shut();
    buttons.forEach(({ b: other }) => other.classList.remove("on"));
    b.focus({ preventScroll: true });
  }
  panel.querySelector(".j-close").addEventListener("click", close);
  addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  panel.querySelector(".j-links").addEventListener("click", close);

  canvas.addEventListener("pointerdown", (e) => { if (shown > 0.9) { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener("pointermove", (e) => { if (dragging) { spin += (e.clientX - lastX) * 0.008; lastX = e.clientX; } });
  const release = () => { dragging = false; };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  dots.forEach((dot, i) => dot.addEventListener("click", () => {
    const span = section.offsetHeight - innerHeight;
    scrollTo({ top: section.offsetTop + span * RAIL[i], behavior: calm ? "auto" : "smooth" });
  }));

  const side = new THREE.Vector3(), front = new THREE.Vector3(), behind = new THREE.Vector3();
  let gateOpened = false, firstShown = false;
  // Every place is drawn once before the visitor reaches it, because the first time a shape or a
  // material is drawn the browser has to prepare it, and doing that mid-scroll makes a page stutter.
  // It is done one place per frame, after the first picture is already on screen.
  const scout = new THREE.PerspectiveCamera(40, 1.6, 0.1, 220);
  const toWarm = STOPS.slice(1).map((stop) => stop.x);

  // ---- one frame
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - clock) / 1000 || 0.016);
    clock = now;
    if (toWarm.length && firstShown) {
      const wx = toWarm.shift();
      for (const o of scene.children) if (o.userData.cx !== undefined) o.visible = Math.abs(o.userData.cx - wx) < 58;
      const was = suited;
      if ((wx > 138) !== was) me.dress(wx > 138 ? PROFESSIONAL : STUDENT);
      scout.position.set(wx + 2, 3.3, 14.5); scout.lookAt(wx + 2, 2.3, 0);
      renderer.render(scene, scout);
      if ((wx > 138) !== was) me.dress(was ? PROFESSIONAL : STUDENT);
    }
    shown += (progress - shown) * Math.min(1, dt * 9);
    const x = roadX(shown), t = now / 1000;
    const moving = Math.abs(progress - shown) > 0.0006 && shown < 0.885;
    const inHub = ease(clamp01((shown - 0.86) / 0.06));
    const inClass = ease(near(x, 62, 3.2));
    const onStage = ease(near(x, 94, 4.5));
    const graduating = ease(near(x, 124, 7));
    const cheer = graduating * (moving ? 0.4 : 1);

    // facing: along the road while walking; towards the visitor at the start, on stage, at graduation and at the end
    const face = Math.max(onStage, inHub, cheer * 0.85);
    const yaw = lerp(Math.PI / 2, 0, face) + inHub * spin;
    person.position.set(x, 0, onStage * -1.2 + inClass * -2.4);
    person.rotation.y = yaw;
    body.position.y = onStage * 1.05 + inHub * 0.55;

    // the walk is motion capture, and its clock is the distance covered, so his feet never slide
    const walking = moving && inClass < 0.5 ? 1 : 0;
    gait += (walking - gait) * Math.min(1, dt * 7);
    const cycle = me.actions.walk.getClip().duration, phase = ((x / 2.7) % 1 + 1) % 1;
    me.actions.walk.time = phase * cycle;
    me.actions.walk.setEffectiveWeight(gait); me.actions.idle.setEffectiveWeight(1 - gait);
    me.mixer.update(dt);
    if (walking && Math.floor(phase * 2) !== footfall) sfx.step();
    footfall = Math.floor(phase * 2);
    // then the clip is bent into what he is doing here. f is the way he faces; r is his right.
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
    const wave = inHub * (1 - clamp01((shown - 0.95) / 0.03)), flick = Math.sin(t * 7) * 0.35;
    if (inClass > 0.01) seated(me, fx, fz, inClass);
    if (onStage > 0.01) {   // the microphone comes up to his mouth, and the other hand is open to the crowd
      me.aim("RightArm", rx * 0.5 + fx * 0.6, -0.5, rz * 0.5 + fz * 0.6, onStage); me.aim("RightForeArm", -rx * 0.55 + fx * 0.35, 0.9, -rz * 0.55 + fz * 0.35, onStage);
      me.aim("LeftArm", -rx * 0.9, -0.35 + Math.sin(t * 2.2) * 0.2, -rz * 0.9, onStage * 0.9); me.aim("LeftForeArm", -rx * 0.7 + fx * 0.5, 0.25, -rz * 0.7 + fz * 0.5, onStage * 0.9);
    }
    if (wave > 0.01) { me.aim("RightArm", rx * 0.75, 0.6, rz * 0.75, wave); me.aim("RightForeArm", rx * (0.25 + flick), 1, rz * (0.25 + flick), wave); }
    if (cheer > 0.01) for (const [side, sx] of [["Right", 1], ["Left", -1]]) { me.aim(side + "Arm", rx * 0.45 * sx, 1, rz * 0.45 * sx, cheer); me.aim(side + "ForeArm", rx * 0.15 * sx, 1, rz * 0.15 * sx, cheer); }
    if (near(x, 172, 26) > 0 && inHub < 0.5) me.bones.Neck.rotateY(Math.sin(t * 0.9) * 0.5 * near(x, 172, 26));   // looking for the next board

    // only what is within sight of him is drawn at all: the road is long, and most of it is far away
    const kids = scene.children;
    for (let i = 0; i < kids.length; i++) { const cx = kids[i].userData.cx; if (cx !== undefined) kids[i].visible = Math.abs(cx - x) < 58; }
    // everyone else nearby keeps moving too
    for (const one of cast) {
      if (Math.abs(one.x - x) > 30) continue;
      one.h.mixer.update(dt);
      if (one.pose) one.pose(one.h, t);
    }

    if ((x > 138) !== suited) { suited = x > 138; me.dress(suited ? PROFESSIONAL : STUDENT); }
    backpack.visible = x < 108 && onStage < 0.3;
    laptop.visible = x < 60 && inClass < 0.5;
    myDeskLaptop.visible = x > 59;
    mic.visible = onStage > 0.05;
    gradCap.visible = x > 114 && x < 136;
    scroll.visible = gradCap.visible;
    folder.visible = x > 142 && x < 202;
    headset.visible = x > 206 && x < 264;

    carry(backpack, "Spine2", yaw, 0.02, -0.33);
    carry(laptop, "LeftHand", yaw, -0.22, 0.05); laptop.rotation.y = yaw;
    carry(mic, "RightHand", yaw, 0.1, 0.06);
    carry(folder, "LeftHand", yaw, -0.22, 0.04);
    carry(gradCap, "HeadTop_End", yaw, 0.0, 0);
    carry(scroll, "RightHand", yaw, 0.05, 0.05);
    carry(headset, "Head", yaw, 0.2, 0.02);

    // the camera walks beside him, then comes round to the front
    const narrow = camera.aspect < 1;
    // it starts behind him, looking at the doors; once he is through, it swings round to walk beside him
    const follow = 1 - ease(clamp01((shown - 0.036) / 0.055));
    side.set(x + 2, narrow ? 4.2 : 3.3, narrow ? 19 : 14.5);
    behind.set(x - (narrow ? 10.5 : 7.6), narrow ? 4.6 : 3.3, narrow ? 0 : -3.1);
    front.set(HUB_X, narrow ? 3.6 : 3.3, narrow ? 17.5 : 12.6);
    camera.position.lerpVectors(side, behind, follow).lerp(front, inHub);
    camera.position.y += onStage * 1.2;
    camera.lookAt(
      lerp(lerp(x + 2, x + 9, follow), HUB_X, inHub),
      lerp(lerp(2.3 + onStage * 1.2, narrow ? 0.9 : 2.9, follow), narrow ? 2.9 : 2.7, inHub),
      follow * (narrow ? 0 : -1.6));   // aimed a little left, so he and the doors sit clear of the title
    const gate = ease(clamp01((shown - 0.004) / 0.04));
    for (const leaf of leaves) leaf.hinge.rotation.y = -leaf.side * gate * 1.75;
    if (gate > 0.02 && !gateOpened) { gateOpened = true; sfx.open(); } else if (gate < 0.01) gateOpened = false;
    sun.position.set(x - 8, 18, 12); sun.target.position.set(x, 0, -2);
    back.position.set(x + 6, 7, -14); back.target.position.set(x, 2, 0);

    // each place has its own paper: the ground, the road and the air all take its colour
    let chapter = CHAPTER_ENDS.findIndex((end) => shown < end);
    if (chapter < 0) chapter = LAST;
    const startAt = chapter ? CHAPTER_ENDS[chapter - 1] : 0, blend = clamp01((shown - startAt) / 0.045);
    skyA.set(SKIES[Math.max(0, chapter - 1)]); skyB.set(SKIES[chapter]);
    skyNow.lerpColors(skyA, skyB, ease(blend));
    scene.background.copy(skyNow); scene.fog.color.copy(skyNow);
    ground.material.color.copy(skyNow);
    road.material.color.copy(skyNow).multiplyScalar(1.7);

    // small things that move by themselves
    notes.forEach((note) => {
      const life = (t * 0.35 + note.userData.seed) % 1;
      note.position.set(note.userData.x + Math.sin(life * 6 + note.userData.seed) * 0.8, 3.4 + life * 4.6, -0.6);
      note.material.opacity = onStage * Math.sin(life * Math.PI);
      note.quaternion.copy(camera.quaternion);
    });
    spots.children.forEach((child, i) => { if (child.material.transparent) child.material.opacity = 0.05 + onStage * (0.13 + 0.05 * Math.sin(t * 2 + i)); });
    audience.forEach((p, i) => { p.body.position.y = onStage * Math.abs(Math.sin(t * 3 + i * 1.3)) * 0.12; });
    caps.forEach((cap) => {
      const life = (t * 0.42 + cap.userData.seed) % 1;
      cap.position.set(cap.userData.x, 2.6 + Math.sin(life * Math.PI) * 5.2, -4.6);
      cap.rotation.set(life * 7, life * 4, life * 5);
      cap.visible = graduating > 0.08;
    });
    // his parents: his father nods, proud; his mother joins her hands
    father.actions.agree.setEffectiveWeight(graduating); father.actions.idle.setEffectiveWeight(1 - graduating);
    if (graduating > 0.01) {
      const mf = Math.sin(-0.4), mz = Math.cos(-0.4);
      for (const [side, sx] of [["Right", 1], ["Left", -1]]) {
        mother.aim(side + "Arm", -mz * 0.4 * sx + mf * 0.35, -0.85, mf * 0.4 * sx + mz * 0.35, graduating);
        mother.aim(side + "ForeArm", mz * 0.75 * sx + mf * 0.5, 0.62, -mf * 0.75 * sx + mz * 0.5, graduating);
      }
    }
    rickshaw.position.x = 208 - ((t * 3.4) % 66);
    labelFrames.forEach((box, i) => { box.visible = Math.sin(t * 1.4 + i * 2.1) > -0.4; });
    const lit = clamp01((x - 224) / 22) * WALL.cols;
    if (Math.abs(x - 248) < 58) {
      for (let i = 0; i < WALL.cols; i++) for (let j = 0; j < WALL.rows; j++) {
        const k = (i * WALL.rows + j) * 3, on = i < lit, fail = (i * 7 + j * 13) % 11 === 0;
        const flicker = on ? 0.82 + 0.18 * Math.sin(t * 3 + i + j) : 1;
        wallColors[k] = (on ? (fail ? 1 : 0.96) : 0.24) * flicker;
        wallColors[k + 1] = (on ? (fail ? 0.77 : 0.94) : 0.22) * flicker;
        wallColors[k + 2] = (on ? (fail ? 0.2 : 0.9) : 0.19) * flicker;
      }
      wall.instanceColor.needsUpdate = true;
    }
    if (Math.floor(lit) > litBefore) sfx.data();
    litBefore = Math.floor(lit);
    rings.rotation.y = t * 0.08;
    ideas.forEach((idea) => {
      const u = idea.userData, a = u.a + t * 0.16;
      idea.position.set(HUB_X + Math.sin(a) * u.r, u.y + Math.sin(t * 1.3 + u.seed) * 0.3, Math.cos(a) * u.r * 0.6 - 0.6);
      idea.scale.setScalar(inHub * (0.9 + 0.1 * Math.sin(t * 2.4 + u.seed)));
      idea.visible = inHub > 0.02;
    });

    // captions
    if (chapter !== chapterNow) {
      if (chapterNow >= 0) sfx.chapter(chapter);
      chapterNow = chapter;
      hud.place.textContent = `${String(chapter + 1).padStart(2, "0")} / ${String(LAST + 1).padStart(2, "0")}  ${dots[chapter].textContent}`;
      chapters.forEach((li, i) => li.classList.toggle("on", i === chapter));
      dots.forEach((dot, i) => { dot.classList.toggle("on", i === chapter); dot.setAttribute("aria-current", i === chapter ? "step" : "false"); });
    }
    const where = "X " + x.toFixed(1).padStart(5, "0"), done = String(Math.round(shown * 100)).padStart(3, "0") + "%";
    if ((tick = (tick + 1) % 4) === 0 && hud.x.textContent !== where) hud.x.textContent = where;
    if (hud.done.textContent !== done) { hud.done.textContent = done; hud.bar.style.transform = `scaleX(${shown.toFixed(4)})`; }
    if (onStage > 0.8 && t - noteAt > 0.42) { noteAt = t; sfx.note(Math.floor(t * 2.4) * 3 % 8); }
    title.classList.toggle("away", shown > 0.035);
    hint.classList.toggle("away", shown > 0.02);
    const hubOn = shown > 0.93;
    if (hub.classList.contains("on") !== hubOn) { hub.classList.toggle("on", hubOn); if (!hubOn) close(); }

    // the skills, projects and work circle him; whichever is in front is clearest
    if (hubOn) {
      if (!dragging && held === null) spin += dt * spinSpeed;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      for (const item of buttons) {
        const a = item.angle + spin * item.dir * 0.9;
        // on a narrow screen the ring is tighter and taller, so every label stays on screen
        const r = item.radius * (narrow ? 0.5 : 1), y = narrow ? 2.7 + (item.height - 2.7) * 1.9 : item.height;
        point.set(HUB_X + Math.sin(a) * r, y, Math.cos(a) * r * 0.72).project(camera);
        const depth = Math.cos(a);
        item.b.style.transform = `translate(-50%, -50%) translate(${((point.x + 1) / 2 * w).toFixed(1)}px, ${((1 - point.y) / 2 * h).toFixed(1)}px) scale(${(0.78 + 0.26 * (depth + 1) / 2).toFixed(3)})`;
        item.b.style.opacity = (0.3 + 0.7 * (depth + 1) / 2).toFixed(2);
        item.b.style.zIndex = depth > 0 ? "3" : "1";
      }
    }
    renderer.render(scene, camera);
    if (!firstShown) { firstShown = true; section.classList.add("ready"); performance.mark("journey-ready"); }
  }

  // draw only while the section is on screen
  new IntersectionObserver(([entry]) => {
    const was = running;
    running = entry.isIntersecting && !document.hidden;
    if (running && !was) { clock = performance.now(); requestAnimationFrame(frame); }
  }).observe(section);
  document.addEventListener("visibilitychange", () => {
    const box = section.getBoundingClientRect(), visible = !document.hidden && box.bottom > 0 && box.top < innerHeight;
    if (visible && !running) { running = true; clock = performance.now(); requestAnimationFrame(frame); } else if (document.hidden) running = false;
  });
  return true;
}

// Without 3D, or when the visitor asks for less motion, the journey is still there as plain text
// and the hub is a list: the page loses the walk, not the content.
function plainHub() {
  const hub = section.querySelector(".j-hub");
  for (const node of NODES) {
    const item = document.createElement("details");
    item.className = "j-plain k-" + node.kind;
    const summary = Object.assign(document.createElement("summary"), { textContent: node.name });
    const where = Object.assign(document.createElement("p"), { className: "j-where", textContent: node.where });
    const what = Object.assign(document.createElement("p"), { textContent: node.what });
    const solved = Object.assign(document.createElement("p"), { textContent: node.solved });
    const links = document.createElement("p");
    links.className = "j-links";
    links.append(...node.links.map(([text, href]) => Object.assign(document.createElement("a"), { textContent: text, href })));
    item.append(summary, where, what, solved, links);
    hub.append(item);
  }
}

const role = document.getElementById("role");
if (role) {
  const ROLES = ["AI Trainer", "Scientific Computing Expert", "Python Developer", "Java & AI Engineer", "AI Model Evaluator"];
  let at = 0;
  setInterval(() => {
    at = (at + 1) % ROLES.length;
    if (calm) { role.textContent = ROLES[at]; return; }
    role.classList.add("out");
    setTimeout(() => { role.textContent = ROLES[at]; role.classList.remove("out"); }, 360);
  }, 2400);
}

if (section && canvas) {
  // the signs are painted with the heading font, so it has to be loaded before the scene is built
  const ready = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('700 40px "Hanken Grotesk"'), document.fonts.load('600 40px Sora')]).catch(() => {}) : Promise.resolve();
  ready.then(() => {
    // The class comes first: it is what gives the canvas a size to be measured.
    if (calm) { plainHub(); return; }
    section.classList.add("live");
    const meter = section.querySelector(".j-load b"), fill = section.querySelector(".j-load i");
    loadHuman("assets/models/Xbot.glb", (part) => {
      if (meter) { meter.textContent = Math.round(part * 100) + "%"; fill.style.transform = `scaleX(${part.toFixed(3)})`; }
    }).then((humans) => { if (!start(humans)) throw new Error("no 3D"); }).catch((err) => {
      console.warn("3D journey unavailable", err);
      section.classList.remove("live");
      plainHub();
    });
  });
}
