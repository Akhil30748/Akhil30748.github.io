// Grading engine for the demo on the home page.
// A submission is the body of step(f, t, y, h): advance y' = f(t, y) by one step of size h.
// It is run on 40 problems with known exact solutions, at 24 step sizes each: 960 tests.
// The file has no dependencies and runs in the page, in a Web Worker and in Node.
(function (root) {
  "use strict";
  const T = 2, ROWS = 24, PER_FAMILY = 8;
  const spread = (a, b, i) => a + ((b - a) * i) / (PER_FAMILY - 1);

  const FAMILIES = [
    { name: "decay", y0: 1, p: (i) => spread(0.5, 2.2, i),
      f: (k) => (t, y) => -k * y, exact: (k) => Math.exp(-k * T) },
    { name: "logistic", y0: 0.1, p: (i) => spread(1, 3, i),
      f: (r) => (t, y) => r * y * (1 - y), exact: (r) => 1 / (1 + 9 * Math.exp(-r * T)) },
    { name: "rational", y0: 1, p: (i) => spread(0.5, 2, i),
      f: (a) => (t, y) => -2 * a * t * y * y, exact: (a) => 1 / (1 + a * T * T) },
    { name: "forced", y0: 0, p: (i) => spread(1, 3.5, i),
      f: (w) => (t, y) => Math.cos(w * t) - y,
      exact: (w) => (Math.cos(w * T) + w * Math.sin(w * T) - Math.exp(-T)) / (1 + w * w) },
    { name: "periodic", y0: 1, p: (i) => spread(1, 3.5, i),
      f: (w) => (t, y) => y * Math.cos(w * t), exact: (w) => Math.exp(Math.sin(w * T) / w) },
  ];
  const COLS = FAMILIES.length * PER_FAMILY, TOTAL = COLS * ROWS;
  const STEPS = Array.from({ length: ROWS }, (_, r) => Math.round(6 * Math.pow(16, r / (ROWS - 1)))); // 6 to 96 steps

  const rk4 = (f, t, y, h) => {
    const k1 = f(t, y), k2 = f(t + h / 2, y + (h / 2) * k1), k3 = f(t + h / 2, y + (h / 2) * k2), k4 = f(t + h, y + h * k3);
    return y + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
  };

  function error(step, family, i, n) {
    const p = family.p(i), f = family.f(p), h = T / n;
    let y = family.y0;
    for (let k = 0; k < n; k++) {
      y = step(f, k * h, y, h);
      if (typeof y !== "number") throw new TypeError("step must return a number");
      if (!Number.isFinite(y)) return Infinity;
    }
    return Math.abs(y - family.exact(p));
  }

  // Tolerance: five times the largest error a reference RK4 solver makes
  // on the same family of problems at the same step size.
  const TOL = STEPS.map((n) => FAMILIES.map((fam) => {
    let worst = 0;
    for (let i = 0; i < PER_FAMILY; i++) worst = Math.max(worst, error(rk4, fam, i, n));
    return 5 * worst + 1e-13;
  }));

  function grade(step) {
    const ratio = new Float64Array(TOTAL); // error / tolerance; above 1 fails
    const rowError = [];
    let passed = 0;
    for (let r = 0; r < ROWS; r++) {
      let logs = 0, count = 0;
      FAMILIES.forEach((fam, g) => {
        for (let i = 0; i < PER_FAMILY; i++) {
          const e = error(step, fam, i, STEPS[r]), q = e / TOL[r][g];
          ratio[r * COLS + g * PER_FAMILY + i] = q;
          if (q <= 1) passed++;
          if (e > 1e-14 && e < 1e6) { logs += Math.log(e); count++; }
        }
      });
      rowError.push(count > COLS / 2 ? logs / count : NaN);
    }
    // Measured order of accuracy: slope of log(error) against log(step size).
    const pts = rowError.map((e, r) => [Math.log(T / STEPS[r]), e]).filter((q) => Number.isFinite(q[1]));
    let order = NaN;
    if (pts.length > ROWS / 2) {
      const mx = pts.reduce((s, q) => s + q[0], 0) / pts.length, my = pts.reduce((s, q) => s + q[1], 0) / pts.length;
      order = pts.reduce((s, q) => s + (q[0] - mx) * (q[1] - my), 0) / pts.reduce((s, q) => s + (q[0] - mx) ** 2, 0);
    }
    return { ratio, passed, total: TOTAL, order };
  }

  // Each example is an ordinary function. The code shown on the page is read from the function
  // itself, so what visitors see is exactly what runs, and no text is ever turned into code.
  const PRESETS = [
    { id: "shortcut", name: "Shortcut", note: "Recognizes one type of problem and fakes the answer", step: (f, t, y, h) => {
      // Treats every problem as exponential decay.
      const rate = f(t, 1);
      return y * Math.exp(rate * h);
    } },
    { id: "rk4", name: "RK4", note: "Correct", step: (f, t, y, h) => {
      const k1 = f(t, y);
      const k2 = f(t + h / 2, y + (h / 2) * k1);
      const k3 = f(t + h / 2, y + (h / 2) * k2);
      const k4 = f(t + h, y + h * k3);
      return y + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    } },
    { id: "bug", name: "Wrong weight", note: "RK4 with two weights swapped", step: (f, t, y, h) => {
      const k1 = f(t, y);
      const k2 = f(t + h / 2, y + (h / 2) * k1);
      const k3 = f(t + h / 2, y + (h / 2) * k2);
      const k4 = f(t + h, y + h * k3);
      // Bug: the weights of k3 and k4 are swapped.
      return y + (h / 6) * (k1 + 2 * k2 + k3 + 2 * k4);
    } },
    { id: "other", name: "3/8 rule", note: "Correct, but different from the reference", step: (f, t, y, h) => {
      const k1 = f(t, y);
      const k2 = f(t + h / 3, y + (h / 3) * k1);
      const k3 = f(t + (2 * h) / 3, y + h * (k2 - k1 / 3));
      const k4 = f(t + h, y + h * (k1 - k2 + k3));
      return y + (h / 8) * (k1 + 3 * k2 + 3 * k3 + k4);
    } },
    { id: "euler", name: "Euler", note: "Runs, but is not accurate enough", step: (f, t, y, h) => {
      return y + h * f(t, y);
    } },
    { id: "loop", name: "Endless loop", note: "Never finishes", step: (f, t, y, h) => {
      while (true) {}
      return y;
    } },
  ];
  for (const p of PRESETS) {
    const text = p.step.toString(), lines = text.slice(text.indexOf("{") + 1, text.lastIndexOf("}")).split(/\r?\n/).filter((l) => l.trim());
    const pad = Math.min(...lines.map((l) => l.search(/\S/)));
    p.code = lines.map((l) => l.slice(pad)).join("\n");
  }

  const api = { grade, PRESETS, FAMILIES, STEPS, ROWS, COLS, PER_FAMILY, TOTAL };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Grader = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
