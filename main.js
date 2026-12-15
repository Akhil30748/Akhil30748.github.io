// Shared behaviour: reveal on scroll, mobile nav, portrait tilt.
document.documentElement.classList.add("js");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

const io = new IntersectionObserver(
  (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }),
  { threshold: 0.12 }
);
window.observeReveals = () => document.querySelectorAll(".reveal:not(.in)").forEach((el) => io.observe(el));
window.observeReveals();

const toggle = document.querySelector(".nav-toggle");
const menu = document.querySelector(".nav ul");
if (toggle) {
  toggle.addEventListener("click", () => toggle.setAttribute("aria-expanded", menu.classList.toggle("open")));
  menu.addEventListener("click", (e) => { if (e.target.tagName === "A") { menu.classList.remove("open"); toggle.setAttribute("aria-expanded", false); } });
}

// Portrait tilt
const frame = document.querySelector(".portrait .frame");
if (frame && !reduce) {
  const box = frame.parentElement;
  box.addEventListener("mousemove", (e) => {
    const r = box.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    frame.style.transform = `perspective(900px) rotateY(${x * 12}deg) rotateX(${-y * 12}deg)`;
  });
  box.addEventListener("mouseleave", () => (frame.style.transform = ""));
}
