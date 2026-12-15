// Grades one prepared example away from the page, so the page can stop it if it never finishes.
importScripts("grader.js");
onmessage = ({ data: id }) => {
  try {
    const example = Grader.PRESETS.find((p) => p.id === id);
    const t0 = performance.now();
    const result = Grader.grade(Grader.compile(example.code));
    postMessage({ ok: true, ...result, ms: performance.now() - t0 });
  } catch (err) {
    postMessage({ ok: false, message: String((err && err.message) || err) });
  }
};
