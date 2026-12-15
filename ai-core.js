// The calculations behind the "How AI works" section. Everything here is small but real:
// the network trains, the tokenizer learns its merges, and the probabilities come from counts.
// No dependencies; runs in the browser and in Node.
(function (root) {
  "use strict";
  const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const softmax = (a) => { const m = Math.max(...a), e = a.map((v) => Math.exp(v - m)), s = e.reduce((x, y) => x + y, 0); return e.map((v) => v / s); };
  const cosine = (a, b) => dot(a, b) / (Math.sqrt(dot(a, a) * dot(b, b)) || 1);

  // ---- 1. Neural network: 2 inputs, two hidden layers, 1 output, trained with Adam.
  function network(seed = 7) {
    const rnd = dice(seed), S = [2, 12, 12, 1], data = [];
    for (let i = 0; i < 180; i++) { const c = i % 2, t = 0.35 + (i / 180) * 2.7, a = t * 2.1 + c * Math.PI; data.push([(Math.cos(a) * t) / 3.1 + (rnd() - 0.5) * 0.07, (Math.sin(a) * t) / 3.1 + (rnd() - 0.5) * 0.07, c ? 1 : -1]); }
    const W = [], B = [], mW = [], vW = [], mB = [], vB = [];
    for (let l = 0; l < 3; l++) {
      const n = S[l] * S[l + 1], scale = l ? 1.6 / Math.sqrt(S[l]) : 3;
      W.push(Float64Array.from({ length: n }, () => (rnd() * 2 - 1) * scale)); B.push(Float64Array.from({ length: S[l + 1] }, () => (rnd() * 2 - 1) * (l ? 0.2 : 1.5)));
      mW.push(new Float64Array(n)); vW.push(new Float64Array(n)); mB.push(new Float64Array(S[l + 1])); vB.push(new Float64Array(S[l + 1]));
    }
    const A = S.map((n) => new Float64Array(n)), D = S.map((n) => new Float64Array(n)), gW = W.map((w) => new Float64Array(w.length)), gB = B.map((b) => new Float64Array(b.length));
    let steps = 0, loss = 1, right = 0;
    function forward(x, y) {
      A[0][0] = x; A[0][1] = y;
      for (let l = 0; l < 3; l++) for (let j = 0; j < S[l + 1]; j++) { let z = B[l][j]; for (let i = 0; i < S[l]; i++) z += W[l][j * S[l] + i] * A[l][i]; A[l + 1][j] = Math.tanh(z); }
      return A[3][0];
    }
    function train() {
      gW.forEach((g) => g.fill(0)); gB.forEach((g) => g.fill(0)); loss = 0; right = 0;
      for (const [x, y, t] of data) {
        const o = forward(x, y); loss += (o - t) ** 2; if (o * t > 0) right++;
        D[3][0] = (o - t) * (1 - o * o);
        for (let l = 2; l >= 0; l--) {
          for (let i = 0; i < S[l]; i++) { let d = 0; for (let j = 0; j < S[l + 1]; j++) { gW[l][j * S[l] + i] += D[l + 1][j] * A[l][i]; d += W[l][j * S[l] + i] * D[l + 1][j]; } D[l][i] = d * (1 - A[l][i] ** 2); }
          for (let j = 0; j < S[l + 1]; j++) gB[l][j] += D[l + 1][j];
        }
      }
      steps++; loss /= data.length;
      const adam = (p, g, m, v) => { for (let i = 0; i < p.length; i++) { const q = g[i] / data.length; m[i] = 0.9 * m[i] + 0.1 * q; v[i] = 0.99 * v[i] + 0.01 * q * q; p[i] -= (0.02 * (m[i] / (1 - 0.9 ** steps))) / (Math.sqrt(v[i] / (1 - 0.99 ** steps)) + 1e-8); } };
      for (let l = 0; l < 3; l++) { adam(W[l], gW[l], mW[l], vW[l]); adam(B[l], gB[l], mB[l], vB[l]); }
    }
    return { data, forward, train, get steps() { return steps; }, get loss() { return loss; }, get accuracy() { return right / data.length; } };
  }

  // ---- 2. Tokenizer: byte-pair encoding. The most frequent neighboring pair is merged, again and again.
  const WORDS = { the: 14, learn: 6, learning: 7, learner: 3, learned: 4, train: 5, training: 7, trained: 4, trainer: 3, test: 6, testing: 6, tested: 4, tester: 2, model: 8, models: 5, token: 4, tokens: 5, in: 8, is: 6, an: 4 };
  function tokenizer(words = WORDS) {
    const list = Object.entries(words).map(([w, n]) => [["·", ...w], n]), ids = new Map(), merges = [];
    list.forEach(([w]) => w.forEach((c) => { if (!ids.has(c)) ids.set(c, ids.size); }));
    const join = (w, a, b) => { const o = []; for (let i = 0; i < w.length; i++) if (w[i] === a && w[i + 1] === b) { o.push(a + b); i++; } else o.push(w[i]); return o; };
    for (let k = 0; k < 60; k++) {
      const count = new Map();
      for (const [w, n] of list) for (let i = 0; i + 1 < w.length; i++) { const key = w[i] + " " + w[i + 1]; count.set(key, (count.get(key) || 0) + n); }
      let best = null; for (const [key, n] of count) if (!best || n > best[1]) best = [key, n];
      if (!best || best[1] < 4) break;
      const [a, b] = best[0].split(" "); merges.push([a, b, best[1]]); ids.set(a + b, ids.size); list.forEach((e) => { e[0] = join(e[0], a, b); });
    }
    // Every stage of encoding one text: letters first, then one merge at a time.
    const stages = (string) => { let w = string.split(" ").flatMap((x) => ["·", ...x]); const out = [{ tokens: w, merge: null }]; for (const [a, b, n] of merges) { const q = join(w, a, b); if (q.length !== w.length) out.push({ tokens: (w = q), merge: [a, b, n] }); } return out; };
    return { merges, ids, stages };
  }

  // ---- 3. Embeddings: words that keep the same company get similar vectors.
  // Count neighbors, weigh them (positive pointwise mutual information), keep the 3 main directions.
  const GROUPS = { animals: ["cat", "dog", "horse", "rabbit"], fruits: ["apple", "mango", "banana", "orange"], vehicles: ["car", "bus", "train", "truck"], code: ["python", "java", "bash", "sql"] };
  const FRAMES = { animals: ["the W runs in the field", "feed the W some food", "a hungry W sleeps", "the W has soft fur"], fruits: ["eat a ripe W", "the W tastes sweet", "peel the W and slice it", "a fresh W from the tree"], vehicles: ["drive the W on the road", "the W needs fuel", "park the W near the station", "a fast W with four wheels"], code: ["write a W script", "run the W query on the server", "debug the W program", "a short W function"] };
  function embeddings() {
    const rnd = dice(17), lines = [];
    for (const g in GROUPS) for (const w of GROUPS[g]) for (const f of FRAMES[g]) if (rnd() < 0.8) lines.push(f.replace("W", w).split(" "));
    const words = [...new Set(Object.values(GROUPS).flat())], ctx = [...new Set(lines.flat())].filter((c) => !words.includes(c) && !["the", "a", "in", "on", "and", "it", "from", "with"].includes(c));
    const C = words.map((w) => ctx.map((c) => lines.reduce((s, l) => s + (l.includes(w) && l.includes(c) ? 1 : 0), 0))), total = C.flat().reduce((a, b) => a + b, 0);
    const r = C.map((q) => q.reduce((a, b) => a + b, 0)), k = ctx.map((_, j) => C.reduce((s, q) => s + q[j], 0));
    const M = C.map((q, i) => q.map((v, j) => (v ? Math.max(0, Math.log((v * total) / (r[i] * k[j]))) : 0)));
    const mean = ctx.map((_, j) => M.reduce((s, q) => s + q[j], 0) / M.length), X = M.map((q) => q.map((v, j) => v - mean[j])), axes = [];
    for (let a = 0; a < 3; a++) {
      let v = ctx.map(() => rnd() - 0.5);
      for (let it = 0; it < 300; it++) {
        for (const u of axes) { const p = dot(u, v); v = v.map((q, j) => q - p * u[j]); }
        const s = X.map((q) => dot(q, v)); v = ctx.map((_, j) => X.reduce((t, q, i) => t + q[j] * s[i], 0)); const n = Math.sqrt(dot(v, v)); v = v.map((q) => q / n);
      }
      axes.push(v);
    }
    const P = X.map((q) => axes.map((a) => dot(q, a))), big = Math.max(...P.flat().map(Math.abs));
    const group = words.map((w) => Object.keys(GROUPS).find((g) => GROUPS[g].includes(w)));
    const nearest = (i) => words.map((_, j) => [j, cosine(M[i], M[j])]).filter(([j]) => j !== i).sort((a, b) => b[1] - a[1]);
    return { words, group, points: P.map((p) => p.map((v) => v / big)), nearest, sentences: lines.length };
  }

  // ---- 4. Attention: each word compares its query with every key; softmax turns scores into weights.
  // The vectors are a small hand-made example. Features: [person or animal, object, action, state].
  const TOKENS = ["the", "cat", "chased", "the", "toy", "because", "it", "was", "playful"];
  const KEY = [[0.1, 0.1, 0, 0], [2.4, 0.3, 0.2, 0.6], [0.2, 0.2, 2.2, 0], [0.1, 0.1, 0, 0], [0.3, 2.3, 0.2, 0.1], [0, 0, 0.4, 0.4], [0.9, 0.5, 0, 0.2], [0, 0, 0.3, 0.8], [0.7, 0, 0.2, 2.3]];
  const QUERY = [[0.8, 0.2, 0, 0], [0.4, 0.1, 1.5, 1.2], [1.8, 1.7, 0.2, 0], [0.1, 1.1, 0, 0], [0.2, 0.4, 1.7, 0], [0, 0, 1.3, 1.3], [2.3, 0.5, 0, 1.0], [0.9, 0, 0, 1.8], [2.1, 0.2, 0.1, 0.3]];
  const attention = () => ({ tokens: TOKENS, weights: QUERY.map((q) => softmax(KEY.map((k) => dot(q, k) / Math.sqrt(4)))) });

  // ---- 5. Next word: count which word follows the last two, and turn the counts into probabilities.
  const TEXT = "the sky is blue today . the sky is blue and clear . the sky is blue again . the sky is clear today . the sky is gray today . the sky is dark at night . the sea is blue and calm . the sea is calm today . the model is fast today . the model is fast and small . the model is ready to test . the model is ready to learn . the test is ready to run . the test is hard to pass . the test is hard to cheat . the model can pass the test . the model can learn the task . the model can fail the test . the grader can run the test . the grader can check the answer . the grader can check the model . the answer is right this time . the answer is wrong this time . the answer is right again . we can test the model again . we can run the test today .";
  function wordModel(text = TEXT) {
    const w = text.split(" "), two = new Map(), one = new Map(), add = (m, k, v) => { if (!m.has(k)) m.set(k, new Map()); m.get(k).set(v, (m.get(k).get(v) || 0) + 1); };
    for (let i = 0; i + 1 < w.length; i++) { if (w[i] !== ".") add(one, w[i], w[i + 1]); if (i && w[i] !== "." && w[i - 1] !== ".") add(two, w[i - 1] + " " + w[i], w[i + 1]); }
    const next = (words) => { const m = two.get(words.slice(-2).join(" ")) || one.get(words[words.length - 1]), all = [...m.values()].reduce((a, b) => a + b, 0); return [...m].map(([k, n]) => [k, n / all]).sort((a, b) => b[1] - a[1]); };
    return { next, size: w.filter((q) => q !== ".").length };
  }

  // ---- 6. Step by step: a product split into easy parts.
  function steps(a, b) { const tens = Math.floor(b / 10) * 10, ones = b - tens; return { a, b, tens, ones, p: a * tens, q: a * ones, total: a * tens + a * ones }; }

  // ---- 7. Fine-tuning: the same model and the same few examples, from a trained start and from zero.
  function tuning(seed = 3) {
    const rnd = dice(seed), K = 14, phi = (x) => Array.from({ length: K }, (_, k) => Math.exp(-(((x - k / (K - 1)) / 0.085) ** 2)));
    const base = (x) => 0.75 * Math.sin(x * 9) + 0.25 * Math.cos(x * 17), task = (x) => base(x) + 0.75 * Math.exp(-(((x - 0.62) / 0.13) ** 2));
    const make = (f, n, noise) => Array.from({ length: n }, (_, i) => { const x = (i + 0.5) / n; return { x, y: f(x) + (rnd() - 0.5) * noise, h: phi(x) }; });
    const learn = (w, set, rate) => { for (const s of set) { const e = s.y - dot(w, s.h); s.h.forEach((v, k) => { w[k] += rate * e * v; }); } };
    const old = make(base, 80, 0.04), few = make(task, 9, 0.02), start = new Array(K).fill(0);
    for (let i = 0; i < 900; i++) learn(start, old, 0.15);
    let tuned = [...start], fresh = new Array(K).fill(0), count = 0;
    const at = (w, x) => dot(w, phi(x)), miss = (w) => { let s = 0; for (let i = 0; i <= 100; i++) s += (at(w, i / 100) - task(i / 100)) ** 2; return Math.sqrt(s / 101); };
    return { few, task, at, get tuned() { return tuned; }, get fresh() { return fresh; }, get count() { return count; }, step() { learn(tuned, few, 0.06); learn(fresh, few, 0.06); count++; }, reset() { tuned = [...start]; fresh.fill(0); count = 0; }, errors: () => [miss(tuned), miss(fresh)] };
  }

  // ---- 8. Retrieval: compare the question with every document and keep the closest.
  const DOCS = [["Returns", "you can return an item within 30 days of delivery"], ["Refunds", "a refund reaches your card 5 days after the return"], ["Shipping", "standard shipping takes 3 days and express takes 1 day"], ["Tracking", "track your order with the link in the email"], ["Warranty", "every laptop has a 2 year warranty for repair"], ["Password", "reset your password from the login page"], ["Payments", "pay with card or bank transfer at checkout"], ["Gift cards", "gift cards never expire and work online"], ["Support hours", "support is open from 9 to 6 on weekdays"], ["Student offer", "students get a 10 percent discount with an id"]];
  const QUESTIONS = ["how many days to return an item", "how long does shipping take", "reset my login password", "is my laptop covered by a warranty for repair"];
  function retrieval() {
    const stop = new Set(["a", "an", "the", "to", "of", "in", "on", "is", "my", "your", "you", "can", "with", "and", "for", "by", "how", "does", "at", "or", "from"]), root = (w) => w.replace(/(ing|s)$/, "");
    const cut = (t) => t.toLowerCase().split(/\W+/).filter((w) => w && !stop.has(w)).map(root), docs = DOCS.map(([t, d]) => cut(t + " " + d)), vocab = [...new Set(docs.flat())];
    const idf = vocab.map((v) => Math.log((1 + docs.length) / (1 + docs.filter((d) => d.includes(v)).length)) + 1), vec = (w) => vocab.map((v, i) => w.filter((q) => q === v).length * idf[i]), D = docs.map(vec);
    return { docs: DOCS, questions: QUESTIONS, search: (q) => { const v = vec(cut(q)); return D.map((d, i) => [i, cosine(v, d)]).sort((a, b) => b[1] - a[1]); } };
  }

  // ---- 9. Agent: choose a tool, read the result, decide again, until the goal is met.
  function agent(seed) {
    const rnd = dice(seed), goal = "Report the average temperature", log = [], state = {};
    const tools = { search: () => { state.data = Array.from({ length: 3 }, () => 24 + Math.floor(rnd() * 13)); return `found ${state.data.join(", ")}`; }, code: () => { state.mean = state.data.reduce((a, b) => a + b, 0) / 3; return `(${state.data.join(" + ")}) / 3 = ${state.mean.toFixed(1)}`; }, api: () => { state.sent = true; return `report sent: ${state.mean.toFixed(1)} °C`; } };
    const decide = () => (!state.data ? "search" : state.mean === undefined ? "code" : !state.sent ? "api" : null);
    for (let t; (t = decide()); ) log.push([t, tools[t]()]);
    return { goal, log };
  }

  const api = { network, tokenizer, embeddings, attention, wordModel, steps, tuning, retrieval, agent, dice };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.AI = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
