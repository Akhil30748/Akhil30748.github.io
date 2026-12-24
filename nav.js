// Top bar: marks the section being read, shows reading progress, and opens the jump menu
// (button, Ctrl K or /). The menu lists every section, AI topic and link.
(function () {
  "use strict";
  const bar = document.querySelector(".top"), links = [...bar.querySelectorAll("nav a")], line = bar.querySelector(".progress"), glide = bar.querySelector(".glide");
  const home = !!document.getElementById("hero-canvas");
  let scheduled = false, current = null;
  const spots = home ? links.filter((a) => a.getAttribute("href")[0] === "#").map((a) => [a, document.querySelector(a.hash)]).filter((s) => s[1]) : [];
  const page = links.find((a) => a.getAttribute("aria-current") === "page");
  function mark() {
    scheduled = false;
    const room = document.documentElement.scrollHeight - innerHeight;
    line.style.transform = `scaleX(${room > 0 ? Math.min(1, scrollY / room) : 0})`;
    let best = null, low = -Infinity;
    for (const [a, el] of spots) { const t = el.getBoundingClientRect().top; if (t < innerHeight * 0.4 && t > low) { low = t; best = a; } }
    if (room - scrollY < 4 && spots.length) best = spots[spots.length - 1][0];
    const now = best || page || null;
    if (now !== current) {
      if (current && current !== page) current.removeAttribute("aria-current");
      if (now && now !== page) now.setAttribute("aria-current", "true");
      current = now;
    }
    if (now && now.offsetWidth) {
      glide.style.opacity = 1;
      glide.style.width = now.offsetWidth + "px";
      glide.style.transform = `translateX(${now.offsetLeft}px)`;
    } else glide.style.opacity = 0;
  }
  const later = () => { if (!scheduled) { scheduled = true; requestAnimationFrame(mark); } };
  addEventListener("scroll", later, { passive: true });
  addEventListener("resize", later);
  document.fonts.ready.then(later);
  later();

  const at = home ? "" : "index.html", S = (name, id, note) => [name, at + "#" + id, note];
  const GROUPS = [
    ["Sections", [
      S("Grader", "grader", "Watch code being tested"), S("Solvers", "projects", "Waves, heat, chaos and meshes"),
      S("How AI works", "ai", "Nine ideas, running live"), S("Experience", "experience", "Turing, Mercor, Tao Digitals"),
      S("Services", "services", "What I can build for you"), S("Skills", "skills", "Linked to the projects that use them"),
      S("About", "about", "Background"), S("Education", "education", "Degree, certificates, awards"),
      ["Case studies", "portfolio.html", "Nine projects in detail"], S("Contact", "contact", "Email and profiles"),
    ]],
    ["AI topics", [
      ["Neural network", "network", "Learns from its mistakes"], ["Tokenization", "tokens", "Text into numbered pieces"], ["Embeddings", "embeddings", "Words placed by meaning"],
      ["Attention", "attention", "Which words matter"], ["Language model", "nextword", "Predicts the next word"], ["Chain of thought", "steps", "One step at a time"],
      ["Fine-tuning", "tuning", "Adapts a trained model"], ["Retrieval (RAG)", "retrieval", "Looks up facts first"], ["AI agents", "agent", "Tools in a loop"],
    ].map(([name, id, note]) => S(name, "ai-" + id, note))],
    ["Links", [
      ["Resume", "assets/Sai_Akhil_Boddepalli_Resume.pdf", "One page"], ["Email", "mailto:akhilworking98@gmail.com", "akhilworking98@gmail.com"],
      ["LinkedIn", "https://www.linkedin.com/in/sai-akhil-boddepalli-22594a27b/", "Profile"], ["GitHub", "https://github.com/Akhil30748", "Code"],
      ["wave-lab demo", "https://akhil30748.github.io/wave-lab/", "Opens the simulator"], ["Walk the journey again", "index.html#journey", "From college to today"],
    ]],
  ];

  const menu = document.createElement("dialog");
  menu.className = "menu";
  menu.setAttribute("aria-label", "Jump to");
  menu.innerHTML = '<div class="find"><label for="find">Jump to</label><input id="find" type="search" placeholder="Section, topic or link" autocomplete="off" spellcheck="false"><button type="button" class="shut">Close</button></div><div class="found"></div><p class="none" hidden>Nothing matches. Try "attention" or "resume".</p>';
  document.body.append(menu);
  const input = menu.querySelector("input"), list = menu.querySelector(".found"), none = menu.querySelector(".none");
  for (const [title, items] of GROUPS) {
    const box = document.createElement("section"), h = document.createElement("h2"), ul = document.createElement("ul");
    h.textContent = title;
    for (const [name, href, note] of items) {
      const li = document.createElement("li"), a = document.createElement("a"), b = document.createElement("b"), s = document.createElement("span");
      b.textContent = name; s.textContent = note; a.href = href;
      a.dataset.words = `${name} ${note} ${title}`.toLowerCase();
      a.append(b, s);
      a.addEventListener("click", (e) => {
        menu.close();
        if (name !== "Play the opening again") return;
        e.preventDefault();
        try { sessionStorage.removeItem("opening-seen"); } catch (err) { /* it will simply play */ }
        location.assign(location.pathname.replace(/[^/]*$/, "") + "index.html?opening=" + Date.now());
      });
      li.append(a); ul.append(li);
    }
    box.append(h, ul); list.append(box);
  }
  const shown = () => [...list.querySelectorAll("li:not([hidden]) a")];
  const pick = (a) => {
    list.querySelectorAll("a.on").forEach((q) => q.classList.remove("on"));
    if (a) { a.classList.add("on"); a.scrollIntoView({ block: "nearest" }); }
  };
  function filter() {
    const q = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    list.querySelectorAll("a").forEach((a) => { a.parentElement.hidden = !q.every((w) => a.dataset.words.includes(w)); });
    list.querySelectorAll("section").forEach((x) => { x.hidden = !x.querySelector("li:not([hidden])"); });
    none.hidden = shown().length > 0;
    pick(q.length ? shown()[0] : null);
  }
  function open() {
    input.value = "";
    filter();
    menu.showModal();
    list.scrollTop = 0;
    if (matchMedia("(hover: hover)").matches) input.focus(); else menu.querySelector(".shut").focus();
  }
  input.addEventListener("input", filter);
  menu.addEventListener("keydown", (e) => {
    const all = shown(), i = all.findIndex((a) => a.classList.contains("on"));
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && all.length) {
      e.preventDefault();
      pick(all[e.key === "ArrowDown" ? (i + 1) % all.length : (Math.max(i, 0) - 1 + all.length) % all.length]);
    } else if (e.key === "Enter" && e.target === input && i >= 0) { e.preventDefault(); all[i].click(); }
  });
  menu.querySelector(".shut").addEventListener("click", () => menu.close());
  menu.addEventListener("click", (e) => { if (e.target === menu) menu.close(); });
  const button = document.getElementById("jump");
  button.hidden = false;
  button.addEventListener("click", open);
  addEventListener("keydown", (e) => {
    if (menu.open) return;
    if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey)) { e.preventDefault(); open(); }
  });
})();
