// Grades one prepared example away from the page, so the page can stop it if it never finishes.
importScripts("grader.js?v=20");
onmessage = ({ data: id }) => {
  try {
    const example = Grader.PRESETS.find((p) => p.id === id);
    if (!example) throw new Error("Unknown example");
    const t0 = performance.now();
    const result = Grader.grade(example.step);
    postMessage({ ok: true, ...result, ms: performance.now() - t0 });
  } catch (err) {
    postMessage({ ok: false, message: String((err && err.message) || err) });
  }
};
