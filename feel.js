// How the site feels under the hand: interface sounds and a cursor that reacts.
// Every sound is made here from plain oscillators, so there are no audio files to download.
// Sound is off until the visitor turns it on, and the choice is remembered.

let audio = null, master = null, on = false;

function wake() {
  if (!audio) {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    master = audio.createGain();
    master.gain.value = 0.55;
    master.connect(audio.destination);
  }
  if (audio.state === "suspended") audio.resume();
}

/** One short tone. `slide` bends the pitch over its length (2 = up an octave, 0.5 = down one). */
function tone(pitch, length, shape = "sine", loud = 0.1, slide = 0, wait = 0) {
  if (!on) return;
  wake();
  const start = audio.currentTime + wait, o = audio.createOscillator(), g = audio.createGain();
  o.type = shape;
  o.frequency.setValueAtTime(pitch, start);
  if (slide) o.frequency.exponentialRampToValueAtTime(pitch * slide, start + length);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(loud, start + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, start + length);
  o.connect(g).connect(master);
  o.start(start);
  o.stop(start + length + 0.03);
}

const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];   // C major pentatonic, two octaves

export const sfx = {
  get on() { return on; },
  hover() { tone(1900, 0.025, "square", 0.018); },
  press() { tone(480, 0.09, "triangle", 0.13, 1.7); },
  step() { tone(120, 0.07, "sine", 0.13, 0.55); },
  chapter(i) { tone(SCALE[i % 8], 0.55, "sine", 0.1); tone(SCALE[i % 8] * 1.5, 0.7, "sine", 0.05, 0, 0.08); },
  open() { tone(620, 0.1, "triangle", 0.1, 1.5); tone(930, 0.16, "sine", 0.06, 0, 0.07); },
  shut() { tone(520, 0.1, "triangle", 0.09, 0.6); },
  note(i) { tone(SCALE[i % 8] * 2, 0.4, "sine", 0.06); },
  data() { tone(2200 + Math.random() * 1400, 0.018, "square", 0.012); },
};

// ---- the switch in the top bar
const button = document.getElementById("sound");
function set(next) {
  on = next;
  if (on) wake();
  if (button) { button.setAttribute("aria-pressed", String(on)); button.querySelector("span").textContent = on ? "Sound on" : "Sound off"; }
  try { localStorage.setItem("sound", on ? "on" : "off"); } catch (err) { /* private mode: the choice just is not remembered */ }
}
if (button) {
  button.hidden = false;
  button.addEventListener("click", () => { set(!on); if (on) sfx.open(); });
  let saved = "off";
  try { saved = localStorage.getItem("sound") || "off"; } catch (err) { /* same */ }
  // a browser only allows sound after a click, so a remembered "on" starts with the first one
  if (saved === "on") addEventListener("pointerdown", () => set(true), { once: true });
}

// ---- every link and button answers
const live = "a, button, summary, [role='tab']";
let last = null;
addEventListener("pointerover", (e) => {
  const hit = e.target.closest && e.target.closest(live);
  if (hit && hit !== last) sfx.hover();
  last = hit;
});
addEventListener("click", (e) => { if (e.target.closest && e.target.closest(live) && e.target.closest(live) !== button) sfx.press(); });

// ---- a ring that follows the pointer and opens over anything that can be used
if (matchMedia("(hover: hover) and (pointer: fine)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const ring = document.createElement("div");
  ring.className = "pointer";
  ring.setAttribute("aria-hidden", "true");
  document.body.append(ring);
  let x = -100, y = -100, rx = -100, ry = -100, seen = false;
  addEventListener("pointermove", (e) => {
    x = e.clientX; y = e.clientY;
    if (!seen) { seen = true; rx = x; ry = y; ring.classList.add("in"); }
    ring.classList.toggle("hot", Boolean(e.target.closest && e.target.closest(live)));
  }, { passive: true });
  document.addEventListener("pointerleave", () => { seen = false; ring.classList.remove("in"); });
  addEventListener("pointerdown", () => ring.classList.add("down"));
  addEventListener("pointerup", () => ring.classList.remove("down"));
  (function follow() {
    rx += (x - rx) * 0.22; ry += (y - ry) * 0.22;
    ring.style.transform = `translate(${rx.toFixed(1)}px, ${ry.toFixed(1)}px)`;
    requestAnimationFrame(follow);
  })();
}
