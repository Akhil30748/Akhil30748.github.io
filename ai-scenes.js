// 3D scenes for the "How AI works" section. The numbers come from ai-core.js.
// Each builder fills `root`, reports progress with `say`, and returns its camera and update().
export function aiScenes({ THREE, dots, strands, SILVER, ORANGE, STEEL, smooth }) {
  const WHITE = new THREE.Color(0xffffff), mix = (a, b, k) => new THREE.Color().copy(a).lerp(b, k);
  const near = (v, goal, dt, speed = 6) => v + (goal - v) * (dt ? 1 - Math.exp(-dt * speed) : 1);

  // Text that always faces the viewer. Drawn in white and tinted, so it can change color.
  function chip(root, words, { size = 2, box = false, mono = true, color = SILVER } = {}) {
    const c = document.createElement("canvas"), g = c.getContext("2d"), map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, color }));
    s.renderOrder = 5;
    let now = null;
    s.say = (text) => {
      if (text === now) return; now = text;
      const font = `500 56px ${mono ? '"Geist Mono", Consolas, monospace' : 'Geist, "Segoe UI", Arial, sans-serif'}`, pad = box ? 26 : 6;
      g.font = font;
      const w = Math.ceil(g.measureText(text).width) + pad * 2;
      c.width = w; c.height = 92;
      g.font = font; g.textBaseline = "middle"; g.fillStyle = "#fff";
      if (box) { g.fillStyle = "rgba(255,255,255,0.1)"; g.fillRect(2, 2, w - 4, 88); g.strokeStyle = "#fff"; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, 88); g.fillStyle = "#fff"; }
      g.fillText(text, pad, 48);
      map.dispose(); map.needsUpdate = true;
      s.wide = (w / 92) * size * 1.5; s.scale.set(s.wide, size * 1.5, 1);
    };
    s.show = (opacity, tone) => { s.material.opacity = opacity; if (tone) s.material.color.copy(tone); s.visible = opacity > 0.01; };
    s.say(words); root.add(s);
    return s;
  }
  const clean = (root) => () => root.traverse((o) => { if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); } });
  const circle = (set, from, n, r, at, axis = "y") => { for (let i = 0; i < n; i++) { const p = (k) => { const a = (k / n) * Math.PI * 2, u = Math.cos(a) * r, v = Math.sin(a) * r; return axis === "y" ? [at[0] + u, at[1], at[2] + v] : [at[0] + u, at[1] + v, at[2]]; }; set.place(from + i, p(i), p(i + 1)); } };
  const tint = (set, from, n, c, k) => { for (let i = from; i < from + n; i++) { set.light(i, 0, c, k); set.light(i, 1, c, k); } };

  return {
    // The surface is the network's answer at every point. Training bends it until it separates the spirals.
    network(root, say) {
      const G = 36, W = 40, TALL = 6, edges = [], at = [], z = new Float32Array(G * G);
      for (let i = 0; i < G * G; i++) { at.push([((i % G) / (G - 1) - 0.5) * 2.3, (((i / G) | 0) / (G - 1) - 0.5) * 2.3]); if (i % G) edges.push([i - 1, i]); if (i >= G) edges.push([i - G, i]); }
      const net = strands(edges.length), points = dots(180), c = new THREE.Color();
      root.add(net.mesh, points.mesh);
      let seed = 7, ai = AI.network(seed), carry = 0, hold = 0;
      const draw = () => {
        at.forEach(([x, y], i) => { z[i] = ai.forward(x, y); });
        edges.forEach(([a, b], k) => {
          net.place(k, [at[a][0] * W / 2.3, z[a] * TALL, at[a][1] * W / 2.3], [at[b][0] * W / 2.3, z[b] * TALL, at[b][1] * W / 2.3]);
          [a, b].forEach((q, e) => { const v = z[q] * 0.5 + 0.5; c.copy(SILVER).lerp(ORANGE, smooth(0.35, 0.8, v)); net.light(k, e, c, 0.2 + 0.5 * Math.abs(z[q])); });
        });
        ai.data.forEach(([x, y, t], i) => points.set(i, x * W / 2.3, t * (TALL + 1.4), y * W / 2.3, t > 0 ? ORANGE : SILVER, 0.95, 1.15));
        net.send(); points.send();
        say(`Training step ${ai.steps}. ${Math.round(ai.accuracy * 100)}% of points on the right side`);
      };
      for (let i = 0; i < 10; i++) ai.train();
      draw();
      return { radius: 66, tilt: 0.66, spin: 0.2, update(dt) {
        carry += dt * 16;
        for (; carry >= 1; carry--) if (ai.steps < 130) ai.train();
        if (ai.steps >= 130) { hold += dt; if (hold > 3) { hold = 0; ai = AI.network((seed += 4)); ai.train(); } }
        draw();
      } };
    },

    // Byte-pair encoding. The front row is the current split; earlier rows move back.
    tokens(root, say) {
      const coder = AI.tokenizer(), TEXT = ["testing the models", "the trainer learned", "trained models learning"];
      const MAXC = 26, MAXS = 26, frames = strands(MAXS * MAXC * 8), letters = Array.from({ length: MAXC }, () => chip(root, "a", { size: 2.4 })), ids = Array.from({ length: 5 }, () => chip(root, "0", { size: 1.9, color: ORANGE }));
      root.add(frames.mesh);
      const CW = 2.15, GAP = 0.8;
      let pick = 0, stages, layout, now = 0, time = 0, depth = 0, x = new Float32Array(MAXC), glyph;
      const open = () => {
        stages = coder.stages(TEXT[pick]); glyph = [...stages[0].tokens]; now = 0; time = 0; depth = 0;
        layout = stages.map(({ tokens }) => { let p = 0; const boxes = tokens.map((t) => { const w = t.length * CW + 0.5, b = { x: p, w, t }; p += w + GAP; return b; }); const all = p - GAP; boxes.forEach((b) => { b.x -= all / 2; }); return boxes; });
        letters.forEach((l, i) => { if (i < glyph.length) l.say(glyph[i] === "·" ? "_" : glyph[i]); });
        spots().forEach((q, i) => { x[i] = q; });
      };
      const spots = () => layout[now].flatMap((b) => [...b.t].map((_, i) => b.x + 0.25 + (i + 0.5) * CW));
      const draw = (dt) => {
        depth = near(depth, now, dt, 9);
        spots().forEach((q, i) => { x[i] = near(x[i], q, dt, 11); });
        const merged = stages[now].merge ? stages[now].merge[0] + stages[now].merge[1] : "", last = now === stages.length - 1;
        letters.forEach((l, i) => { l.position.set(x[i], 0, 0.1); l.show(i < glyph.length ? (glyph[i] === "·" ? 0.35 : 1) : 0, WHITE); });
        let k = 0;
        const line = (a, b, c, v) => { frames.place(k, a, b); frames.light(k, 0, c, v); frames.light(k++, 1, c, v); };
        for (let s = 0; s <= now; s++) {
          const back = depth - s, z = -back * 3.2, v = s === now ? 1 : 0.5 * Math.exp(-back * 0.2);
          for (const b of layout[s]) {
            const c = s === now && (last || b.t === merged) ? ORANGE : SILVER, h = 2.1, r = b.x + b.w;
            line([b.x, -h, z], [r, -h, z], c, v); line([r, -h, z], [r, h, z], c, v); line([r, h, z], [b.x, h, z], c, v); line([b.x, h, z], [b.x, -h, z], c, v);
          }
        }
        frames.mesh.geometry.setDrawRange(0, k * 2); frames.send();
        const done = last ? smooth(0.3, 0.9, time) : 0;
        ids.forEach((t, i) => { const b = layout[now][i]; if (last && b) { t.say(String(coder.ids.get(b.t))); t.position.set(b.x + b.w / 2, -3.2 - 1.8 * done, 0); } t.show(last && b ? done : 0); });
        say(last ? `${glyph.length} characters became ${layout[now].length} tokens, each with its own number` : now ? `Merge "${stages[now].merge[0].replace("·", "_")}" and "${stages[now].merge[1]}", seen ${stages[now].merge[2]} times` : "Start with single characters");
      };
      open(); for (now = Math.min(9, stages.length - 1), depth = now; false; ); draw(0);
      return { radius: 64, tilt: 0.32, yaw: 0.28, sway: 0.3, dispose: clean(root), update(dt) {
        time += dt;
        if (now < stages.length - 1) { if (time > (now ? 0.5 : 1.1)) { now++; time = 0; } }
        else if (time > 3.6) { pick = (pick + 1) % TEXT.length; open(); }
        draw(dt);
      } };
    },

    // Words move from random places to the positions learned from their neighbors in 51 short sentences.
    embeddings(root, say) {
      const E = AI.embeddings(), N = E.words.length, rnd = AI.dice(4), goal = E.points.map((p) => new THREE.Vector3(...p).multiplyScalar(16));
      // Push overlapping words slightly apart so the labels can be read.
      for (let s = 0; s < 120; s++) for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) { const d = goal[i].clone().sub(goal[j]), l = d.length() || 1; if (l < 6.4) { d.multiplyScalar(((6.4 - l) / l) * 0.2); goal[i].add(d); goal[j].sub(d); } }
      const from = goal.map(() => new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(50)), pos = goal.map((g) => g.clone());
      const marks = dots(N), links = strands(N * 3), tags = E.words.map((w) => chip(root, w, { size: 1.75 })), close = E.words.map((_, i) => E.nearest(i));
      root.add(marks.mesh, links.mesh);
      let time = 3, turn = 5, shown = 0;
      const draw = () => {
        const k = smooth(0, 2.4, time), best = close[turn][0];
        pos.forEach((p, i) => p.copy(from[i]).lerp(goal[i], k));
        E.words.forEach((w, i) => {
          const on = i === turn ? 1 : i === best[0] ? 0.8 : 0, c = on ? ORANGE : SILVER;
          marks.set(i, pos[i].x, pos[i].y, pos[i].z, c, on ? 1 : 0.7, on ? 2.2 : 1.4);
          tags[i].position.set(pos[i].x, pos[i].y + 1.9, pos[i].z); tags[i].show(on ? 1 : 0.75, c);
          for (let q = 0; q < 3; q++) { const [j, s] = close[i][q], hot = i === turn && q === 0; links.place(i * 3 + q, pos[i].toArray(), pos[j].toArray()); const v = k * (hot ? 1.2 : 0.3 * s); links.light(i * 3 + q, 0, hot ? ORANGE : SILVER, v); links.light(i * 3 + q, 1, hot ? ORANGE : SILVER, v); }
        });
        marks.send(); links.send();
        say(time < 2.4 ? `Learning from ${E.sentences} short sentences` : `"${E.words[turn]}" is closest to "${E.words[best[0]]}" (similarity ${best[1].toFixed(2)})`);
      };
      draw();
      return { radius: 72, tilt: 0.2, spin: 0.17, dispose: clean(root), update(dt) { time += dt; shown += dt; if (time > 2.6 && shown > 1.9) { shown = 0; turn = (turn + 5) % N; } if (time > 26) time = 0; draw(); } };
    },

    // One word at a time looks at the others. The brighter and thicker the arc, the more it counts.
    attention(root, say) {
      const A = AI.attention(), N = A.tokens.length, SEG = 26, WIDE = 7, arcs = strands(N * WIDE * SEG), ends = dots(N);
      const tags = A.tokens.map((t) => chip(root, t, { size: 2, box: true })), part = A.tokens.map(() => chip(root, "0%", { size: 1.45 }));
      root.add(arcs.mesh, ends.mesh);
      let total = 0; const x = tags.map((t) => { const p = total + t.wide / 2; total += t.wide + 1.3; return p; }).map((p) => p - (total - 1.3) / 2), bend = (p) => -((p / 30) ** 2) * 7;
      const order = [6, 8, 1, 2, 4, 7]; let turn = 0, time = 1, w = A.weights[order[0]].slice();
      const draw = (dt) => {
        const q = order[turn], top = A.weights[q].map((v, i) => [v, i]).filter(([, i]) => i !== q).sort((a, b) => b[0] - a[0])[0];
        A.weights[q].forEach((v, i) => { w[i] = near(w[i], v, dt, 7); });
        for (let i = 0; i < N; i++) {
          const far = Math.abs(x[i] - x[q]), high = i === q ? 5 : 4 + far * 0.27, c = i === top[1] ? ORANGE : SILVER, n = Math.max(1, Math.round(w[i] * 12)), grow = smooth(0, 0.8, time);
          for (let k = 0; k < WIDE; k++) {
            const off = (k - (WIDE - 1) / 2) * 0.34, p = (s) => { const px = x[q] + (x[i] - x[q]) * s + (i === q ? Math.sin(s * Math.PI * 2) * 2 : 0); return [px, 2 + Math.sin(Math.PI * s) * high, bend(px) + off + Math.sin(Math.PI * s) * 2]; };
            const on = Math.abs(k - (WIDE - 1) / 2) <= (n - 1) / 2 ? 0.25 + Math.min(1, w[i] * 1.9) : 0;
            for (let s = 0; s < SEG; s++) { const j = (i * WIDE + k) * SEG + s; arcs.place(j, p((s / SEG) * grow), p(((s + 1) / SEG) * grow)); const glow = 0.75 + 0.6 * Math.max(0, Math.cos((s / SEG - time * 0.8) * Math.PI * 2)) ** 6; arcs.light(j, 0, c, on * glow); arcs.light(j, 1, c, on * glow); }
          }
          ends.set(i, x[i], 2, bend(x[i]), c, w[i] * 1.6, 1 + w[i] * 3);
          tags[i].position.set(x[i], 0, bend(x[i])); tags[i].show(i === q ? 1 : 0.5 + w[i], i === q || i === top[1] ? ORANGE : SILVER);
          part[i].say(`${Math.round(w[i] * 100)}%`); part[i].position.set(x[i], -3, bend(x[i])); part[i].show(0.35 + w[i] * 1.3, i === top[1] ? ORANGE : SILVER);
        }
        arcs.send(); ends.send();
        say(`"${A.tokens[q]}" gives "${A.tokens[top[1]]}" ${Math.round(top[0] * 100)}% of its attention`);
      };
      draw(0);
      root.position.y = -6;
      return { radius: 74, tilt: 0.2, yaw: 0, sway: 0.38, dispose: clean(root), update(dt) { time += dt; if (time > 3.2) { time = 0; turn = (turn + 1) % order.length; } draw(dt); } };
    },

    // The columns are the chances of each next word. One is drawn by chance and joins the sentence.
    nextword(root, say) {
      const M = AI.wordModel(), STARTS = ["the sky is", "the model can", "the answer is", "the test is"], rnd = AI.dice(33), K = 4, RINGS = 20, SEG = 30, rings = strands(K * RINGS * SEG);
      const line = chip(root, "", { size: 2.7, mono: false, color: WHITE }), names = Array.from({ length: K }, () => chip(root, "a", { size: 2 })), part = names.map(() => chip(root, "0%", { size: 1.7 })), flyer = chip(root, "a", { size: 2.4, mono: false, color: ORANGE });
      root.add(rings.mesh);
      const X = (i, n) => (i - (n - 1) / 2) * 12.5;
      let words, list, choice, time, start = 0; const tall = new Float32Array(K);
      const ask = () => { list = M.next(words).slice(0, K); let r = rnd() * list.reduce((s, q) => s + q[1], 0); choice = list.findIndex(([, p]) => (r -= p) <= 0); if (choice < 0) choice = 0; time = 0; };
      const draw = (dt) => {
        const picked = time > 1.5, move = smooth(1.7, 2.5, time), n = list.length;
        line.say(words.join(" ") + (Math.floor(time * 2.5) % 2 && move < 0.5 ? " _" : "  ")); line.position.set(0, 13.5, 0);
        for (let i = 0; i < K; i++) {
          const q = list[i]; tall[i] = near(tall[i], q ? q[1] * smooth(0, 0.7, time) : 0, dt, 9);
          const x = q ? X(i, n) : X(i, K), c = picked && i === choice ? ORANGE : SILVER, count = tall[i] * RINGS;
          for (let k = 0; k < RINGS; k++) { const on = Math.max(0, Math.min(1, count - k)), r = 3.2 + 0.25 * Math.sin(time * 4 + k * 0.6), o = (i * RINGS + k) * SEG; circle(rings, o, SEG, r, [x, -9 + k * 0.92, 0]); tint(rings, o, SEG, c, on * (picked && i !== choice ? 0.22 : 0.65)); }
          if (q) { names[i].say(q[0] === "." ? "end" : q[0]); part[i].say(`${Math.round(q[1] * 100)}%`); names[i].position.set(x, -12, 0); part[i].position.set(x, -7 + count * 0.92, 0); }
          names[i].show(q ? (picked && i !== choice ? 0.4 : 1) : 0, c); part[i].show(q ? (picked && i !== choice ? 0.35 : 0.9) : 0, c);
        }
        flyer.say(list[choice][0] === "." ? "end" : list[choice][0]);
        flyer.position.set(X(choice, n) * (1 - move) + (line.wide / 2 + flyer.wide / 2 - 1.5) * move, -12 + 25.5 * move, 5 * Math.sin(Math.PI * move)); flyer.show(move > 0 ? 1 : 0);
        rings.send();
        say(picked ? `Chosen: "${list[choice][0] === "." ? "end of sentence" : list[choice][0]}" (${Math.round(list[choice][1] * 100)}% chance)` : `Counting what follows "${words.slice(-2).join(" ")}" in ${M.size} words of text`);
      };
      words = STARTS[0].split(" "); ask(); time = 1; draw(0);
      return { radius: 68, tilt: 0.14, yaw: 0, sway: 0.4, dispose: clean(root), update(dt) {
        time += dt;
        if (time > 2.7) { const w = list[choice][0]; if (w === "." || words.length > 8) { start = (start + 1) % STARTS.length; words = STARTS[start].split(" "); } else words = [...words, w]; ask(); }
        draw(dt);
      } };
    },

    // A product as a field of dots, split into two easy parts that are counted one after the other.
    steps(root, say) {
      const MAX = 20 * 30, field = dots(MAX), rnd = AI.dice(8), notes = Array.from({ length: 4 }, () => chip(root, "0", { size: 2.1 }));
      root.add(field.mesh);
      let t, s;
      const ask = () => { s = AI.steps(12 + Math.floor(rnd() * 8), 23 + Math.floor(rnd() * 7)); t = 0; };
      const draw = () => {
        const { a, b, tens, ones, p, q, total } = s, gap = 5 * smooth(1.2, 2, t) * (1 - smooth(7.2, 8, t)), D = 1.36, one = smooth(2.2, 4.2, t), two = smooth(4.7, 6.2, t), end = smooth(7.4, 8.2, t);
        for (let i = 0; i < MAX; i++) {
          if (i >= a * b) { field.set(i, 0, 0, 0, STEEL, 0, 0); continue; }
          const c = i % b, r = (i / b) | 0, right = c >= tens, k = right ? r * ones + (c - tens) : r * tens + c, reach = right ? two * (q + 14) : one * (p + 40), past = reach - k, done = past > 0, hit = done ? Math.max(0, 1 - past / (right ? 12 : 36)) : 0;
          field.set(i, (c - (b - 1) / 2) * D + (right ? gap / 2 : -gap / 2), hit * 4, (r - (a - 1) / 2) * D, end > 0.5 || (done && hit > 0) ? ORANGE : done ? SILVER : STEEL, 0.4 + 0.5 * (done ? 1 : 0) + hit * 0.4, 0.8 + hit);
        }
        field.send();
        const mid = (n, side) => side * (gap / 2) + (side < 0 ? (tens / 2 - b / 2) : (b / 2 - ones / 2)) * D;
        notes[0].say(`${a} × ${b} = ${t > 7.4 ? total : "?"}`); notes[0].position.set(0, 15, 0); notes[0].show(1, t > 7.4 ? ORANGE : WHITE);
        notes[1].say(`${a} × ${tens}${one > 0.9 ? ` = ${p}` : ""}`); notes[1].position.set(mid(0, -1), 8.5, 0); notes[1].show(smooth(1.4, 2.1, t) * (1 - end), one > 0.9 ? SILVER : ORANGE);
        notes[2].say(`${a} × ${ones}${two > 0.9 ? ` = ${q}` : ""}`); notes[2].position.set(Math.max(14, mid(0, 1) + 2), 8.5, 0); notes[2].show(smooth(1.4, 2.1, t) * (1 - end), two > 0.9 ? SILVER : ORANGE);
        notes[3].say(`${p} + ${q} = ${total}`); notes[3].position.set(0, 10.5, 0); notes[3].show(end, SILVER);
        say(t < 1.3 ? "The question" : t < 2.2 ? `Step 1. Split ${b} into ${tens} and ${ones}` : t < 4.6 ? `Step 2. ${a} × ${tens} = ${p}` : t < 7.2 ? `Step 3. ${a} × ${ones} = ${q}` : `Step 4. ${p} + ${q} = ${total}`);
      };
      ask(); t = 3.4; draw();
      return { radius: 66, tilt: 0.6, yaw: 0.1, sway: 0.3, dispose: clean(root), update(dt) { t += dt; if (t > 11) ask(); draw(); } };
    },

    // The same nine examples teach two models: one starts trained, the other starts from zero.
    tuning(root, say) {
      const T = AI.tuning(), SEG = 90, LANES = 7, W = 46, TALL = 8.5, Z = [9, -9], curve = strands(2 * LANES * SEG), aim = strands(2 * SEG), marks = dots(T.few.length * 2), miss = strands(T.few.length * 2);
      root.add(curve.mesh, aim.mesh, marks.mesh, miss.mesh);
      const names = [chip(root, "fine-tuned", { size: 2, mono: false, color: ORANGE }), chip(root, "from zero", { size: 2, mono: false })];
      names.forEach((n, i) => n.position.set(-W / 2 - 1, 12, Z[i]));
      for (let m = 0; m < 2; m++) for (let i = 0; i < SEG; i++) { const p = (k) => [(k / SEG - 0.5) * W, T.task(k / SEG) * TALL, Z[m]]; aim.place(m * SEG + i, p(i), p(i + 1)); tint(aim, m * SEG + i, 1, SILVER, i % 3 ? 0.4 : 0); }
      aim.send();
      let time = 1.5, carry = 0;
      const draw = () => {
        [T.tuned, T.fresh].forEach((w, m) => {
          const y = Array.from({ length: SEG + 1 }, (_, i) => T.at(w, i / SEG) * TALL), c = m ? SILVER : ORANGE;
          for (let l = 0; l < LANES; l++) for (let i = 0; i < SEG; i++) { const z = Z[m] + (l - (LANES - 1) / 2) * 0.75, j = (m * LANES + l) * SEG + i; curve.place(j, [(i / SEG - 0.5) * W, y[i], z], [((i + 1) / SEG - 0.5) * W, y[i + 1], z]); tint(curve, j, 1, c, 0.3 + 0.35 * (1 - Math.abs(l - 3) / 3)); }
          T.few.forEach((s, i) => { const x = (s.x - 0.5) * W, v = T.at(w, s.x) * TALL, off = Math.min(1, Math.abs(v - s.y * TALL) / 3), j = m * T.few.length + i; marks.set(j, x, s.y * TALL, Z[m], SILVER, 0.95, 1.7); miss.place(j, [x, s.y * TALL, Z[m]], [x, v, Z[m]]); tint(miss, j, 1, ORANGE, 0.2 + off); });
        });
        curve.send(); marks.send(); miss.send();
        const [a, b] = T.errors();
        say(`Round ${T.count}. Error ${a.toFixed(2)} fine-tuned, ${b.toFixed(2)} from zero`);
      };
      for (let i = 0; i < 6; i++) T.step();
      draw();
      return { radius: 66, tilt: 0.34, yaw: 0.5, sway: 0.34, dispose: clean(root), update(dt) { time += dt; if (time > 1.4 && T.count < 60) { carry += dt * (T.count < 10 ? 3 : 12); for (; carry >= 1; carry--) T.step(); } if (time > 12) { T.reset(); time = 0; carry = 0; } draw(); } };
    },

    // Retrieval. The closer a document sits to the question, the better it matches.
    retrieval(root, say) {
      const R = AI.retrieval(), N = R.docs.length, SEG = 72, rings = strands(3 * SEG), links = strands(N), marks = dots(N + 1), TRAIL = 16, comet = dots(TRAIL);
      root.add(rings.mesh, links.mesh, marks.mesh, comet.mesh);
      [9, 16, 23].forEach((r, i) => { circle(rings, i * SEG, SEG, r, [0, 0, 0]); tint(rings, i * SEG, SEG, STEEL, 0.55); }); rings.send();
      const tags = R.docs.map(([t]) => chip(root, t, { size: 1.65, mono: false })), ask = chip(root, "?", { size: 2.2, mono: false, color: WHITE }), reply = chip(root, "?", { size: 2, mono: false, color: ORANGE, box: true });
      ask.position.set(0, 15, 0); reply.position.set(0, -18.5, 0);
      const far = new Float32Array(N).fill(23); let turn = 0, time = 2.4, found = R.search(R.questions[0]);
      const draw = (dt) => {
        const score = []; found.forEach(([i, s]) => { score[i] = s; }); const top = found[0][0], ready = smooth(0.4, 1.4, time), done = smooth(1.5, 2.4, time);
        ask.say(R.questions[turn]); reply.say(R.docs[top][1]); reply.show(smooth(2.2, 2.7, time));
        for (let i = 0; i < N; i++) {
          far[i] = near(far[i], time < 0.4 ? 23 : 23 - score[i] * 23, dt, 4);
          const a = (i / N) * Math.PI * 2, p = [Math.cos(a) * far[i], 0, Math.sin(a) * far[i]], hot = i === top && ready > 0.5, c = hot ? ORANGE : SILVER;
          links.place(i, [0, 0, 0], p); links.light(i, 0, c, ready * (0.06 + score[i] * 1.3)); links.light(i, 1, c, ready * (0.06 + score[i] * 1.3));
          marks.set(i, ...p, c, 0.5 + score[i] * 0.6, 1.5 + score[i] * 2); tags[i].position.set(p[0], 1.9, p[2]); tags[i].show(0.5 + score[i], c);
          if (i === top) for (let k = 0; k < TRAIL; k++) { const s = done - k * 0.025, on = done > 0 && done < 1 && s > 0 ? 1 - k / TRAIL : 0; comet.set(k, p[0] * (1 - s), -15 * s * s, p[2] * (1 - s), ORANGE, on, 2.4 * on); }
        }
        marks.set(N, 0, 0, 0, SILVER, 1, 2.8 + 0.4 * Math.sin(time * 5));
        links.send(); marks.send(); comet.send();
        say(time < 0.5 ? `Comparing the question with ${N} documents` : `Best match: "${R.docs[top][0]}" (${found[0][1].toFixed(2)})`);
      };
      draw(0);
      return { radius: 70, tilt: 0.5, yaw: 0, sway: 0.5, dispose: clean(root), update(dt) { time += dt; if (time > 5.6) { time = 0; turn = (turn + 1) % R.questions.length; found = R.search(R.questions[turn]); } draw(dt); } };
    },

    // An agent picks a tool, reads what comes back and decides again until the goal is met.
    agent(root, say) {
      const TOOLS = [["search", -20, 3, -7], ["code", 20, 3, -7], ["api", 0, -5, 17]], SEG = 60, loops = strands(3 * SEG + 5 * 40), TRAIL = 20, comet = dots(TRAIL + 4), core = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(4.4, 1)), new THREE.LineBasicMaterial({ color: 0xeee6d2 }));
      root.add(loops.mesh, comet.mesh, core);
      const tags = TOOLS.map(([n, x, y, z]) => { const c = chip(root, n === "api" ? "API" : n, { size: 2.1, box: true }); c.position.set(x, y + 4.6, z); return c; }), notes = TOOLS.map(([, x, y, z]) => { const c = chip(root, "", { size: 1.6 }); c.position.set(x, y - 4.6, z); return c; }), goal = chip(root, "goal", { size: 2.2, mono: false, color: WHITE });
      goal.position.set(0, 15.5, 0);
      const V = (x, y, z) => new THREE.Vector3(x, y, z), path = TOOLS.map(([, x, y, z]) => { const side = V(-z, 0, x).normalize().multiplyScalar(6), m = V(x / 2, y / 2 + 3, z / 2); return [new THREE.QuadraticBezierCurve3(V(0, 0, 0), m.clone().add(side), V(x, y, z)), new THREE.QuadraticBezierCurve3(V(x, y, z), m.clone().sub(side).add(V(0, -5, 0)), V(0, 0, 0))]; });
      path.forEach(([a, b], i) => { for (let k = 0; k < SEG; k++) { const c = k < SEG / 2 ? a : b, q = (k % (SEG / 2)) / (SEG / 2), s = 2 / SEG; loops.place(i * SEG + k, c.getPoint(q).toArray(), c.getPoint(Math.min(1, q + s)).toArray()); } });
      TOOLS.forEach(([, x, y, z], i) => circle(loops, 3 * SEG + i * 40, 40, 3, [x, y, z], "z"));
      circle(loops, 3 * SEG + 120, 40, 6.6, [0, 0, 0], "z"); circle(loops, 3 * SEG + 160, 40, 7.4, [0, 0, 0]);
      let seed = 5, plan = AI.agent(seed), at = 0, t = 1.1; const v = V(0, 0, 0), T = 2.5;
      const draw = () => {
        const done = at >= plan.log.length, tool = done ? -1 : TOOLS.findIndex(([n]) => n === plan.log[at][0]), think = t < 0.5, go = (t - 0.5) / 0.75, back = (t - 1.6) / 0.75;
        goal.say(plan.goal); goal.show(1, done ? ORANGE : WHITE);
        TOOLS.forEach(([n], i) => {
          const used = plan.log.findIndex(([q]) => q === n), over = used < at || (used === at && t > 1.6), hot = i === tool && !think;
          tags[i].show(hot || over ? 1 : 0.6, hot ? ORANGE : SILVER); notes[i].say(over ? plan.log[used][1] : " "); notes[i].show(over ? 0.9 : 0, hot ? ORANGE : SILVER);
          tint(loops, i * SEG, SEG, hot ? ORANGE : STEEL, hot ? 0.8 : 0.5); tint(loops, 3 * SEG + i * 40, 40, hot ? ORANGE : SILVER, hot ? 1 : over ? 0.7 : 0.35);
        });
        tint(loops, 3 * SEG + 120, 80, done ? ORANGE : SILVER, done ? 0.9 : think ? 0.9 : 0.4);
        for (let k = 0; k < TRAIL; k++) { const a = go - k * 0.03, b = back - k * 0.03, out = go < 1.6 && a >= 0 && a <= 1, home = b >= 0 && b <= 1; if (!done && (out || home)) path[tool][home ? 1 : 0].getPoint(home ? b : a, v); comet.set(k, v.x, v.y, v.z, home ? SILVER : ORANGE, !done && (out || home) ? 1 - k / TRAIL : 0, 2.6 * (1 - k / TRAIL) + 0.3); }
        const beat = done ? 1 + 0.12 * Math.sin(t * 7) : think ? 1 + 0.1 * Math.sin(t * 14) : 1; core.scale.setScalar(beat); core.material.color.copy(done ? ORANGE : SILVER);
        loops.send(); comet.send();
        say(done ? `Goal met in ${plan.log.length} steps` : think ? (at ? "Reading the result, choosing the next tool" : "Reading the goal, choosing a tool") : t < 1.6 ? `Step ${at + 1}. Calling ${plan.log[at][0] === "api" ? "the API" : plan.log[at][0]}` : `Step ${at + 1}. ${plan.log[at][1]}`);
      };
      draw();
      return { radius: 72, tilt: 0.3, yaw: 0, sway: 0.4, dispose: clean(root), update(dt) { t += dt; core.rotation.y += dt * 0.8; core.rotation.x += dt * 0.4; if (at < plan.log.length ? t > T : t > 3) { t = 0; if (at < plan.log.length) at++; else { at = 0; plan = AI.agent((seed += 3)); } } draw(); } };
    },

    // Education: the gauge is the CGPA out of 10. Certificates and awards orbit around it.
    credentials(root, say, host) {
      const SEG = 200, LANES = 5, gauge = strands(SEG * LANES + 11 + 2 * 90), R = 12, ITEMS = [["Salesforce AI Associate", 0], ["Multicloud Network", 0], ["Java Full Stack", 0], ["Core Python", 0], ["Best Lyricist", 1], ["HackVega", 1]];
      const marks = dots(6 + 90), tags = ITEMS.map(([n]) => chip(root, n, { size: 1.65, mono: false })), big = chip(root, "8.32", { size: 5.2, mono: false, color: WHITE }), small = chip(root, "out of 10", { size: 1.7, mono: false });
      big.position.set(0, 0.8, 0); small.position.set(0, -4.2, 0);
      root.add(gauge.mesh, marks.mesh);
      const p = (k, r, z) => { const a = Math.PI / 2 - k * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, z]; };
      for (let l = 0; l < LANES; l++) for (let i = 0; i < SEG; i++) gauge.place(l * SEG + i, p(i / SEG, R + (l - 2) * 0.32, (l - 2) * 0.5), p((i + 1) / SEG, R + (l - 2) * 0.32, (l - 2) * 0.5));
      for (let i = 0; i < 10; i++) { gauge.place(SEG * LANES + i, p(i / 10, R + 1.6, 0), p(i / 10, R + 2.6, 0)); tint(gauge, SEG * LANES + i, 1, SILVER, 0.7); }
      const tilts = [0.42, -0.5], radii = [21, 26], orbit = (g, a) => { const x = Math.cos(a) * radii[g], z = Math.sin(a) * radii[g]; return [x, z * Math.sin(tilts[g]) * 0.8, z * Math.cos(tilts[g])]; };
      for (const g of [0, 1]) for (let i = 0; i < 90; i++) { const j = SEG * LANES + 11 + g * 90 + i; gauge.place(j, orbit(g, (i / 90) * Math.PI * 2), orbit(g, ((i + 1) / 90) * Math.PI * 2)); tint(gauge, j, 1, g ? ORANGE : SILVER, 0.28); }
      let t = 4, hot = -1;
      const cards = host ? [...host.querySelectorAll("[data-credential]")] : [];
      const off = new AbortController();
      cards.forEach((c) => { c.addEventListener("pointerenter", () => { hot = +c.dataset.credential; }, { signal: off.signal }); c.addEventListener("pointerleave", () => { hot = -1; }, { signal: off.signal }); });
      const draw = () => {
        const full = 0.832 * smooth(0, 2.2, t), auto = Math.floor(t / 2.4) % 6, on = hot >= 0 ? hot : auto;
        for (let l = 0; l < LANES; l++) for (let i = 0; i < SEG; i++) { const lit = i / SEG < full, pulse = Math.max(0, Math.cos((i / SEG - t * 0.18) * Math.PI * 2)) ** 24; tint(gauge, l * SEG + i, 1, lit ? ORANGE : STEEL, lit ? 0.6 + pulse * 0.8 : 0.35); }
        ITEMS.forEach(([, g], i) => { const a = t * (g ? -0.2 : 0.16) + (g ? (i - 4) * Math.PI : (i * Math.PI) / 2), q = orbit(g, a), sel = i === on; marks.set(i, ...q, sel || g ? ORANGE : SILVER, 1, sel ? 3.4 : 2.2); tags[i].position.set(q[0], q[1] + 2.5, q[2]); tags[i].show((sel ? 1 : 0.62) * smooth(13, 17, Math.hypot(q[0], (q[1] + 2.5) * 1.6)), sel ? ORANGE : SILVER); // fades while crossing the number
          for (let k = 0; k < 15; k++) { const u = orbit(g, a - (g ? -1 : 1) * (k + 1) * 0.03); marks.set(6 + i * 15 + k, ...u, sel || g ? ORANGE : SILVER, 0.6 * (1 - k / 15), 1.5 * (1 - k / 15)); } });
        cards.forEach((c, i) => c.classList.toggle("on", i === on));
        gauge.send(); marks.send();
        big.say((10 * full).toFixed(2));
        say(ITEMS[on][0]);
      };
      draw();
      return { radius: 78, tilt: 0.16, yaw: 0, sway: 0.34, dispose() { off.abort(); clean(root)(); }, update(dt) { t += dt; draw(); } };
    },
  };
}
