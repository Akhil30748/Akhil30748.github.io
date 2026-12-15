// Case studies. Edit this list to add, remove or reword a project.
const RAW = "https://raw.githubusercontent.com/Akhil30748/";
const PRIVATE = "Client work, source private";

const CASES = [
  {
    id: "heatfv", cat: "Open source", title: "heatfv: 2D finite-volume heat conduction solver",
    ctx: "Personal open-source project · Python, NumPy, SciPy",
    repo: "https://github.com/Akhil30748/heatfv",
    problem: "Most small heat-transfer codes produce a plausible picture and stop there. I wanted a solver for steady and transient 2D conduction where every feature is proven against an exact answer.",
    approach: [
      "Cell-centred finite-volume method on a rectangle, conservative and second-order accurate.",
      "Variable conductivity with harmonic-mean faces, exact for layered materials.",
      "Dirichlet, Neumann and Robin (convection) boundaries that can vary along a side.",
      "Theta-method transient solver; the matrix is factorised once so each step is cheap.",
    ],
    solution: "A compact library (grid, boundary conditions, assembly, steady and transient solvers) plus a 13-test pytest suite built on manufactured and analytic solutions, and a script that regenerates every figure.",
    result: "Observed spatial order 2.00 from 8² to 256² cells, global energy balance error below 1e-10, layered-wall solution exact to 1e-9, and Crank–Nicolson confirmed second order in time.",
    stack: ["Python", "NumPy", "SciPy", "pytest", "Matplotlib"],
    shots: ["heated_plate.png", "convergence.png", "transient_cooling.png"].map((f) => RAW + "heatfv/main/figures/" + f),
  },
  {
    id: "odekit", cat: "Open source", title: "odekit: verified ODE integrators",
    ctx: "Personal open-source project · Python, NumPy",
    repo: "https://github.com/Akhil30748/odekit",
    problem: "Time-stepping code is easy to write and easy to get subtly wrong. I wanted three integrators small enough to read in one sitting, each with its accuracy and stability demonstrated by a test rather than claimed.",
    approach: [
      "Classic fixed-step RK4 for smooth problems.",
      "Adaptive Dormand–Prince 5(4) with error-controlled step size and stage reuse.",
      "An L-stable two-stage implicit method with a Newton solve for stiff problems.",
      "Checked against exact solutions, the matrix exponential and SciPy reference solvers.",
    ],
    solution: "A pure-NumPy library with a 22-test pytest suite and a script that regenerates every figure. Failures such as finite-time blow-up raise a clear error instead of hanging.",
    result: "Observed order 4.02 for RK4 and 2.01 for the implicit method. On a stiff problem the implicit method reaches an error of 4e-6 at a step where RK4 diverges. Robertson kinetics conserves mass to 1e-12.",
    stack: ["Python", "NumPy", "SciPy", "pytest", "Matplotlib"],
    shots: ["convergence.png", "stiff.png", "lorenz.png"].map((f) => RAW + "odekit/main/figures/" + f),
  },
  {
    id: "fem", cat: "Open source", title: "fempoisson: 2D finite-element solver",
    ctx: "Personal open-source project · Python, NumPy, SciPy",
    repo: "https://github.com/Akhil30748/fem-poisson",
    problem: "Finite volumes work well on rectangles, but real parts have corners and cut-outs. I wanted a finite-element solver for diffusion on triangular meshes, with the textbook convergence rates actually measured.",
    approach: [
      "Linear triangular elements with fully vectorised sparse assembly.",
      "Variable coefficient, fixed-value boundaries and flux boundaries.",
      "Mesh generators for a rectangle and an L-shaped domain, with automatic boundary detection.",
      "Patch tests and manufactured solutions as the verification strategy.",
    ],
    solution: "A compact library (mesh, assembly, solver, error norms) with a 17-test pytest suite, including symmetry and maximum-principle checks on the L-shaped domain.",
    result: "Linear fields reproduced to 1e-12. Measured convergence order 1.99 in the solution and 1.00 in its gradient, matching finite-element theory.",
    stack: ["Python", "NumPy", "SciPy sparse", "pytest", "Matplotlib"],
    shots: ["l_shape.png", "convergence.png", "mesh.png"].map((f) => RAW + "fem-poisson/main/figures/" + f),
  },
  {
    id: "wavelab", shots: ["assets/wave-lab.png"], cat: "Open source", title: "wave-lab: interactive 2D wave simulator",
    ctx: "Personal open-source project · JavaScript, HTML canvas",
    repo: "https://github.com/Akhil30748/wave-lab",
    demo: "https://akhil30748.github.io/wave-lab/",
    problem: "Numerical methods are easier to trust when you can see them. I wanted a wave-equation solver that runs live in the browser, where anyone can poke the water and watch diffraction happen.",
    approach: [
      "Leapfrog finite differences for the 2D wave equation, run below the stability limit.",
      "Walls, slits, a slow-speed lens region and an absorbing layer at the edges.",
      "Simulation core kept separate from the interface so it can be tested in Node.",
    ],
    solution: "A dependency-free web app with five scenes and three drawing tools, plus a 10-test suite for the simulation core.",
    result: "Discrete energy conserved to 1e-10 over 3,000 steps, the stability limit of 1/√2 confirmed from both sides, and wave speed correct to within two grid cells.",
    stack: ["JavaScript", "HTML canvas", "Node.js tests", "GitHub Pages"],
  },
  {
    id: "turing", cat: "AI evaluation", title: "Expert engineering tasks for AI agents",
    ctx: "Turing · Terminal-Bench-Science · Five tasks",
    problem: "A useful benchmark has to separate real engineering skill from pattern matching, and its grader has to be fair to correct answers that look different from the reference.",
    approach: [
      "Generate realistic data from a physical model with a known hidden answer.",
      "Write complete instructions: units, conventions, outputs and tolerances.",
      "Set tolerances with an independent solver and 20+ deliberately wrong submissions.",
    ],
    solution: "Complete task packages with a data generator, reference solution, pinned Docker image and a pytest grader that reads files safely and separates grader faults from wrong answers.",
    result: "One task passed script validation with both frontier models scoring 0, and passed every automated review dimension.",
    stack: ["Python", "NumPy", "SciPy", "pytest", "Docker"],
  },
  {
    id: "science", cat: "AI evaluation", title: "Scientific computing tasks with hardened graders",
    ctx: "Mercor · Four tasks",
    problem: "Graders run code and files produced by an AI agent. If one run can affect the next, or a malformed file can crash the parser, the score means nothing.",
    approach: [
      "Isolate each run so it starts clean.",
      "Parse submissions strictly and reject malformed files.",
      "Work through automated checks and reviewer feedback.",
    ],
    solution: "Packaged tasks covering numerical methods, heat transfer, environmental physics and sensor data, each with a reference solution and automated grader.",
    result: "One task passed all 34 of 34 automated checks. Another was redesigned after review so that earlier runs cannot influence the score.",
    stack: ["Python", "NumPy", "SciPy", "pandas", "Docker"],
  },
  {
    id: "longhorizon", cat: "AI evaluation", title: "Long-horizon coding tasks",
    ctx: "Mercor · Nine tasks",
    problem: "Short coding questions no longer challenge strong AI agents. These tasks ask an agent to rebuild an existing scientific tool in pure Python, with output that matches exactly.",
    approach: [
      "Research suitable tools and build large hidden test sets.",
      "Score every case exactly, with no partial matches.",
      "Run timed 3-hour blind trials, scored at 30, 60 and 90 minutes.",
    ],
    solution: "Grading images that keep the reference answers out of the agent's reach and fail safely when something goes wrong.",
    result: "Graders handled 13 injected faults and 6 invalid submissions correctly. Only tasks where agents scored below 0.5 were kept.",
    stack: ["Python", "C/C++ builds", "Docker", "Linux"],
  },
  {
    id: "peer", cat: "Full stack", title: "Peer Review System",
    ctx: "Academic project · Java, Spring Boot, React.js, MySQL",
    problem: "Student project reviews were informal and hard to track. Students needed one place to submit work and give each other structured feedback.",
    approach: [
      "Spring Boot REST APIs backed by MySQL.",
      "React.js dashboards for submissions and reviews.",
      "CRUD operations, input validation and user access handling.",
    ],
    solution: "A collaborative web platform for project submissions and structured peer feedback, with a clean separation between API and interface.",
    result: "A working full-stack application with clean code organisation across front end, back end and database.",
    stack: ["Java", "Spring Boot", "React.js", "MySQL", "REST APIs"],
    note: "Academic project",
  },
  {
    id: "grocery", cat: "Full stack", title: "Grocery Application System",
    ctx: "Academic project · Python, MySQL",
    problem: "A small grocery store needs products, inventory and billing in one place instead of scattered records.",
    approach: [
      "Object-oriented modules for products, inventory and billing.",
      "MySQL for persistent storage.",
      "File-based invoice generation.",
    ],
    solution: "A grocery management application covering the flow from stock to bill.",
    result: "A complete inventory-to-invoice application built on object-oriented design.",
    stack: ["Python", "MySQL", "OOP", "File I/O"],
    note: "Academic project",
  },
];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const list = document.getElementById("cases");
const filters = document.getElementById("filters");

function render(cat) {
  list.innerHTML = CASES.filter((c) => cat === "All" || c.cat === cat).map((c) => {
    const n = String(CASES.indexOf(c) + 1).padStart(2, "0");
    const badge = c.repo
      ? `<a class="badge open" href="${c.repo}" target="_blank" rel="noopener">Open source ↗</a>`
      : `<span class="badge">${c.note || PRIVATE}</span>`;
    return `<article class="card case reveal" id="${c.id}">
      <div class="case-top">
        <div><span class="num mono">${n} · ${esc(c.cat)}</span><h2>${esc(c.title)}</h2><p class="ctx">${esc(c.ctx)}</p></div>
        ${badge}
      </div>
      <div class="case-body">
        <div><h5>Problem</h5><p>${esc(c.problem)}</p></div>
        <div><h5>Approach</h5><ul>${c.approach.map((a) => `<li>${esc(a)}</li>`).join("")}</ul></div>
        <div><h5>Solution</h5><p>${esc(c.solution)}</p></div>
      </div>
      ${c.shots ? `<div class="shots${c.shots.length === 1 ? " one" : ""}">${c.shots.map((s) => `<img loading="lazy" src="${s}" alt="${esc(c.title)} figure">`).join("")}</div>` : ""}
      <div class="result"><b>Result:</b> ${esc(c.result)}</div>
      <div class="case-foot">
        <div class="pills">${c.stack.map((s) => `<span class="pill">${esc(s)}</span>`).join("")}</div>
        <div class="cta">${c.demo ? `<a class="btn primary small" href="${c.demo}" target="_blank" rel="noopener">Live demo →</a>` : ""}${c.repo ? `<a class="btn small" href="${c.repo}" target="_blank" rel="noopener">View repository →</a>` : ""}</div>
      </div>
    </article>`;
  }).join("");
  window.observeReveals();
}

const cats = ["All", ...new Set(CASES.map((c) => c.cat))];
filters.innerHTML = cats.map((c, i) => `<button class="${i ? "" : "on"}" aria-pressed="${!i}" data-cat="${c}">${c}</button>`).join("");
filters.addEventListener("click", (e) => {
  if (e.target.tagName !== "BUTTON") return;
  filters.querySelectorAll("button").forEach((b) => { b.classList.toggle("on", b === e.target); b.setAttribute("aria-pressed", b === e.target); });
  render(e.target.dataset.cat);
});

render("All");
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
