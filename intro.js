// The opening. Each of the 960 points is one test of the correct RK4 solver, graded for real by
// grader.js. A point locks onto the ring when its test passes; when all have passed, the ring
// opens and the visitor flies through it. Plays once per visit and can be skipped at any time.
// Loaded in <head> so the page is covered before its first paint.
(function () {
  "use strict";
  const page = document.documentElement, KEY = "opening-seen";
  let seen = false;
  try { seen = sessionStorage.getItem(KEY) === "1"; } catch (err) { /* storage can be blocked */ }
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const open = () => { page.classList.remove("intro"); page.classList.add("arrive"); dispatchEvent(new Event("intro:open")); };
  if (calm || seen || location.hash) return;
  page.classList.add("intro");
  // Whatever happens, the page is never covered for longer than this.
  const guard = setTimeout(() => { const box = document.getElementById("intro"); if (box) box.remove(); if (page.classList.contains("intro")) open(); }, 9000);

  let ready = false;
  addEventListener("hero:ready", () => { ready = true; }, { once: true });

  function play() {
    const box = document.createElement("div");
    box.id = "intro";
    box.innerHTML = '<canvas aria-hidden="true"></canvas><div class="count" aria-hidden="true"><b>0</b><span>Testing the model</span></div><button type="button">Skip</button>';
    document.body.append(box);
    const canvas = box.querySelector("canvas"), g = canvas.getContext("2d"), number = box.querySelector("b"), words = box.querySelector("span"), count = box.querySelector(".count");
    const TOTAL = Grader.TOTAL, result = Grader.grade(Grader.PRESETS.find((p) => p.id === "rk4").step);
    const ratio = Math.min(devicePixelRatio, 1.5);
    let w, h, R, F;
    const size = () => { w = innerWidth; h = innerHeight; canvas.width = w * ratio; canvas.height = h * ratio; R = Math.min(w, h) * (w < 700 ? 0.36 : 0.29); F = R * 2.6; };
    size();
    addEventListener("resize", size);

    // Points start far away in depth, spiral in, and land in three lanes on the ring.
    const LAND = 2150, FLIGHT = 950, parts = Array.from({ length: TOTAL }, (_, i) => {
      const a = i * 2.39996, lane = i % 3, far = 1.5 + Math.random() * 2.6;
      return { ring: (i / TOTAL) * Math.PI * 2 - Math.PI / 2, lane: 1 + (lane - 1) * 0.045, from: a, far, deep: 2 + Math.random() * 7, swirl: 1.6 + Math.random() * 1.6, at: (i / TOTAL) * LAND, pass: result.ratio[i] <= 1, rush: 0.5 + Math.random() };
    });
    const ease = (k) => 1 - (1 - k) ** 3;
    const place = (p, k) => {
      const e = ease(k), a = p.ring + (1 - e) * p.swirl + (1 - e) * (1 - e) * Math.sin(p.from), r = (p.lane + (1 - e) * p.far) * R, z = (1 - e) * p.deep * R, s = F / (F + z);
      return [w / 2 + Math.cos(a) * r * s, h / 2 + Math.sin(a) * r * s, s];
    };

    const born = performance.now();
    let leave = 0, last = -1, over = false;
    const skip = () => { if (!leave) leave = performance.now(); };
    box.querySelector("button").addEventListener("click", skip);
    const key = (e) => { if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key !== "Tab") skip(); };
    addEventListener("keydown", key);
    addEventListener("wheel", skip, { passive: true, once: true });
    addEventListener("touchmove", skip, { passive: true, once: true });

    function frame(now) {
      if (over) return;
      const t = now - born, done = Math.min(TOTAL, Math.max(0, Math.floor(((t - FLIGHT) / LAND) * TOTAL)));
      let passed = 0;
      for (let i = 0; i < done; i++) if (parts[i].pass) passed++;
      if (passed !== last) { last = passed; number.textContent = passed; }
      const full = done === TOTAL;
      if (full && !leave) words.textContent = passed === TOTAL ? "All tests passed" : `${TOTAL - passed} tests failed`;
      // Wait for the 3D model, but not forever.
      if (!leave && full && t > FLIGHT + LAND + 380 && (ready || t > 5600)) leave = now;

      const out = leave ? Math.min(1, (now - leave) / 1250) : 0, push = out ** 2.6, zoom = 1 + push * 11;
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.globalCompositeOperation = "source-over";
      g.clearRect(0, 0, w, h);
      g.fillStyle = "#0c0d0f";
      g.fillRect(0, 0, w, h);
      if (out > 0) {
        // The inside of the ring becomes a window into the page.
        const hole = R * 0.94 * zoom, soft = g.createRadialGradient(w / 2, h / 2, hole * 0.55, w / 2, h / 2, hole), strong = Math.min(1, out * 3.2);
        soft.addColorStop(0, `rgba(0,0,0,${strong})`); soft.addColorStop(0.82, `rgba(0,0,0,${strong})`); soft.addColorStop(1, "rgba(0,0,0,0)");
        g.globalCompositeOperation = "destination-out";
        g.fillStyle = soft;
        g.beginPath(); g.arc(w / 2, h / 2, hole, 0, Math.PI * 2); g.fill();
      }
      g.globalCompositeOperation = "lighter";
      g.lineCap = "round";
      // A wave of light runs through the ring once everything has passed.
      const turn = t * 0.00016 + push * 1.2, gleam = full ? Math.min(1, (t - FLIGHT - LAND) / 300) : 0;
      if (gleam > 0 && out < 0.9) {
        const ring = R * zoom, halo = g.createRadialGradient(w / 2, h / 2, ring * 0.8, w / 2, h / 2, ring * 1.3);
        halo.addColorStop(0, "rgba(255,106,43,0)"); halo.addColorStop(0.42, `rgba(255,120,60,${0.34 * gleam * (1 - out)})`); halo.addColorStop(1, "rgba(255,106,43,0)");
        g.fillStyle = halo; g.beginPath(); g.arc(w / 2, h / 2, ring * 1.3, 0, Math.PI * 2); g.arc(w / 2, h / 2, ring * 0.8, 0, Math.PI * 2, true); g.fill();
      }
      for (let i = 0; i < TOTAL; i++) {
        const p = parts[i], k = Math.min(1, (t - p.at) / FLIGHT);
        if (k <= 0) continue;
        if (k < 1 && !leave) {
          const [x, y, s] = place(p, k), [u, v] = place(p, Math.max(0, k - 0.05));
          g.strokeStyle = `rgba(255,${(106 + 60 * k) | 0},${(43 + 60 * k) | 0},${0.15 + 0.75 * k})`;
          g.lineWidth = 0.6 + 1.7 * s;
          g.beginPath(); g.moveTo(u, v); g.lineTo(x, y); g.stroke();
        } else {
          const flash = Math.max(0, 1 - (t - p.at - FLIGHT) / 420), a = p.ring + turn, beat = 1 + (full && !leave ? 0.012 * Math.sin(t * 0.012) : 0);
          const r = R * p.lane * beat * (1 + push * 11 * p.rush), x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r, tail = 1 - Math.min(0.75, push * 1.6 * p.rush);
          const glow = (0.75 + 0.25 * flash) * Math.max(0, 1 - out ** 2.4 * 1.15);
          g.strokeStyle = p.pass ? `rgba(${(225 + 30 * flash) | 0},${(230 - 90 * flash) | 0},${(238 - 160 * flash) | 0},${glow})` : `rgba(255,106,43,${glow})`;
          g.lineWidth = 2 + 2.4 * flash + gleam * 1.2 + push * 1.6;
          // At rest a point is a short dash along the ring; on the way out it becomes a streak toward the viewer.
          const b = a - (0.012 + 0.02 * flash) * (1 - Math.min(1, push * 8));
          g.beginPath(); g.moveTo(w / 2 + Math.cos(b) * r * tail, h / 2 + Math.sin(b) * r * tail); g.lineTo(x, y); g.stroke();
        }
      }
      // The scan: one bright arc that runs around the ring as results come in.
      if (!leave && !full && done > 0) {
        const a = (done / TOTAL) * Math.PI * 2 - Math.PI / 2 + turn;
        g.strokeStyle = "rgba(255,150,90,0.9)"; g.lineWidth = 3;
        g.beginPath(); g.arc(w / 2, h / 2, R * 1.1, a - 0.5, a); g.stroke();
      }
      count.style.opacity = leave ? Math.max(0, 1 - out * 4) : 1;
      count.style.transform = `scale(${1 + push * 6})`;
      if (leave && page.classList.contains("intro")) { try { sessionStorage.setItem(KEY, "1"); } catch (err) { /* plays again next time */ } box.querySelector("button").remove(); open(); }
      if (out >= 1) { over = true; clearTimeout(guard); removeEventListener("keydown", key); removeEventListener("resize", size); box.remove(); return; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  const begin = () => { try { play(); } catch (err) { console.warn("Opening unavailable", err); const box = document.getElementById("intro"); if (box) box.remove(); clearTimeout(guard); open(); } };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", begin); else begin();
})();
