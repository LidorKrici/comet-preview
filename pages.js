/* Inner pages: the large picture beside a list, the release finder, the photo viewer and the forms. No animation library here, so they open at once. */
(() => {
  "use strict";
  const $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => [...c.querySelectorAll(s)];

  /* the large picture follows the line under the pointer, the keyboard, or the chosen artist */
  const box = $(".stage-pic"), wide = matchMedia("(min-width:901px)"); let now = "", turn = 0, up = true, after = null; // up: what was asked for is on show
  /* the strongest colour of a photo that is not skin; black and white photos keep the red of the label */
  const room = $("main.artists,main.gigs"), shades = new Map(), shade = (img, cover) => {
    let s = shades.get(img.src);
    if (!s) {
      const N = 40, cv = document.createElement("canvas"), x = cv.getContext("2d", { willReadFrequently: true }), bins = Array.from({ length: 24 }, () => [0, 0, 0]); cv.width = cv.height = N; x.drawImage(img, 0, 0, N, N); const d = x.getImageData(0, 0, N, N).data; let all = 0;
      for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, hi = Math.max(r, g, b), lo = Math.min(r, g, b), v = hi - lo; if (v < .06) continue; const h = (hi === r ? (g - b) / v + 6 : hi === g ? (b - r) / v + 2 : (r - g) / v + 4) % 6 * 60, sat = v / (1 - Math.abs(hi + lo - 1) + 1e-6), skin = !cover && h > 8 && h < 46 && sat < .93, w = v * v * (skin ? .07 : 1); const q = bins[Math.min(23, h / 15 | 0)]; q[0] += w; q[1] += w * h; q[2] += w * Math.min(1, sat); all += w; }
      const top = bins.reduce((a, b) => (b[0] > a[0] ? b : a)); s = all / (N * N) < .0011 ? ["var(--ember)", "var(--hot)"] : (() => { const h = top[1] / top[0], k = Math.max(.55, Math.min(.92, top[2] / top[0] * 1.15)); return [`hsl(${h.toFixed(0)} ${(k * 100).toFixed(0)}% 42%)`, `hsl(${h.toFixed(0)} ${(Math.max(.75, k) * 100).toFixed(0)}% ${h > 215 && h < 290 ? 76 : 68}%)`]; })();
      shades.set(img.src, s);
    }
    return s;
  };
  const paint = s => { room.style.setProperty("--glow", s ? s[0] : "var(--ember)"); room.style.setProperty("--name", s ? s[1] : "var(--hot)"); };
  const tint = img => { if (room && img && img.naturalWidth) paint(shade(img)); };
  /* without a pointer, the room takes the colour of the artist in the middle of the screen, and every artist keeps their own */
  if (room && "IntersectionObserver" in window) {
    const own = async (a, then) => { const i = $("img", a); if (!i) return then(null); try { await i.decode(); then(shade(i)); } catch {} };
    const near = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting && !wide.matches) { near.unobserve(e.target); own(e.target, s => { if (s) $(".a", e.target).style.color = s[1]; }); } }), { rootMargin: "300px 0px" });
    const middle = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting && !wide.matches) own(e.target, paint); }), { rootMargin: "-46% 0px -46% 0px" });
    $$(".line", room).forEach(a => { near.observe(a); middle.observe(a); });
  }
  /* the name under the pointer is lit and the others step back; when the pointer stays, everything else falls and the portrait opens */
  const light1 = matchMedia("(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)"); let leaving = 0, resting = 0, held = null;
  const rise = (a, pointer) => {
    clearTimeout(leaving); if (held === a) return; held = a; clearTimeout(resting); after = null; room.classList.add("hover"); $$(".line.on", room).forEach(l => l !== a && l.classList.remove("on")); a.classList.add("on"); if (!pointer || !light1.matches) { room.classList.remove("fall"); return; }
    const drop1 = () => { after = null; if (held !== a) return; // the lowest let go first, and each turns a little its own way
      const seen = $$(".line,.head,.group-of h2", room).filter(e => e !== a).map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.bottom > -50 && r.top < innerHeight + 50); seen.forEach(([e, r]) => { const k = 1 - Math.min(1, Math.max(0, r.top / innerHeight)), q = Math.random(); e.style.setProperty("--down", `${Math.round(k * 210 + q * 90)}ms`); e.style.setProperty("--up", `${Math.round((1 - k) * 110 + q * 60)}ms`); e.style.setProperty("--fr", `${((q - .5) * 22).toFixed(1)}deg`); e.style.setProperty("--fx", `${Math.round((Math.random() - .5) * 70)}px`); }); room.classList.add("fall");
    };
    resting = setTimeout(() => { if (up) drop1(); else after = drop1; }, 230);
  };
  const settle = () => { clearTimeout(resting); after = null; clearTimeout(leaving); leaving = setTimeout(() => { held = null; room.classList.remove("hover", "fall"); $$(".line.on", room).forEach(l => l.classList.remove("on")); }, 170); };
  /* behind a release: the strongest colour of its cover */
  const haze = $(".haze"), sky = $(".sky:not(.haze)"), still = matchMedia("(prefers-reduced-motion:reduce)").matches;
  if (haze) { const h = $("img", haze); if (h) h.decode().then(() => haze.style.setProperty("--glow", shade(h, true)[0])).catch(() => {}); }
  /* the large sleeve leans towards the pointer, and every cover on the wall throws its own light */
  const big = $(".sleeve.big"); if (big && !still && matchMedia("(hover:hover) and (pointer:fine)").matches) addEventListener("pointermove", e => { big.style.setProperty("--tx", (e.clientX / innerWidth * 2 - 1).toFixed(3)); big.style.setProperty("--ty", (e.clientY / innerHeight * 2 - 1).toFixed(3)); }, { passive: true });
  $$(".shelf").forEach(l => l.addEventListener("pointerover", e => { const a = e.target.closest(".tile"), i = a && $("img", a); if (i && i.naturalWidth && !a.dataset.lit) { a.dataset.lit = 1; $(".sleeve", a).style.setProperty("--glow", shade(i, true)[0]); } }));
  const picture = url => {
    if (!box || url === now) return; now = url || ""; const my = ++turn; up = !url;
    const drop = keep => { $$("img", box).forEach(i => i !== keep && i.remove()); };
    if (!url) { drop(); box.classList.remove("on"); if (room) paint(null); return; }
    const i = new Image(); i.alt = ""; i.src = url;
    i.decode().then(() => true, () => false).then(good => { if (my !== turn) return; up = true; if (good) { box.append(i); box.classList.add("on"); tint(i); setTimeout(() => { if (my === turn) drop(i); }, room ? 520 : 340); } else { drop(); box.classList.remove("on"); if (room) paint(null); } if (after) after(); });
  };
  const index = $(".index .list"), text = $(".stage-text");
  if (box) { const first = $("img", box); now = first ? first.getAttribute("src") : ""; box.classList.toggle("on", !!first); if (first && wide.matches) first.decode().then(() => tint(first)).catch(() => {}); }
  if (box && index && !$(".letter", index)) {
    const look = e => { const a = e.target.closest("a[data-big],.line,.row,.gig"); if (!a || !wide.matches) return; picture(a.dataset.big); if (text && $(".gist", text)) { $(".a", text).textContent = a.dataset.about || $(".a", a).textContent; $(".gist", text).textContent = ($(".gist:not(.last)", a) || {}).textContent || ""; $(".last", text).textContent = a.dataset.last || ""; } };
    let x0 = -1, y0 = -1; index.addEventListener(room ? "pointermove" : "pointerover", e => { if (room && e.clientX === x0 && e.clientY === y0) return; x0 = e.clientX; y0 = e.clientY; look(e); }); index.addEventListener("focusin", look);
    if (room) {
      index.addEventListener("pointermove", e => { const a = e.target.closest(".line"); if (a && wide.matches) rise(a, true); else settle(); });
      index.addEventListener("pointerleave", settle); addEventListener("scroll", () => { if (!$(".line:hover", room)) settle(); }, { passive: true });
      index.addEventListener("focusin", e => { const a = e.target.closest(".line"); if (a && wide.matches && a.matches(":focus-visible")) rise(a); }); index.addEventListener("focusout", settle);
    }
  }
  /* the sky: it leans a little with the pointer, and embers drift off the planet */
  if (sky && !matchMedia("(prefers-reduced-motion:reduce)").matches) {
    const cv = $("canvas", sky), x = cv.getContext("2d"), css = getComputedStyle(document.documentElement).getPropertyValue("--ember").trim().match(/\w\w/g) || ["c4", "20", "1f"], mix = k => `rgb(${css.map(c => Math.round(parseInt(c, 16) * (1 - k) + 255 * k)).join()})`, warm = mix(.22), spark = mix(.68), small = !wide.matches, from = sky.classList.contains("booking-sky") ? (small ? [.55, .22] : [.72, .5]) : (small ? [.6, .1] : [.78, .16]), N = small ? 34 : 90; let W = 0, H = 0, px = 0, py = 0, qx = 0, qy = 0, last = 0;
    const size = () => { W = cv.width = Math.round(sky.offsetWidth * .75); H = cv.height = Math.round(sky.offsetHeight * .75); }; size(); addEventListener("resize", size);
    const born = (e, old) => { const a = Math.random() * 6.283, r = .06 + Math.random() * .3; e.x = from[0] + Math.cos(a) * r * H / W; e.y = from[1] + Math.sin(a) * r; e.u = (Math.random() - .62) * .020; e.v = -.008 - Math.random() * .026; e.life = 5 + Math.random() * 8; e.age = old ? Math.random() * e.life : 0; e.s = .5 + Math.random() * Math.random() * 2.1; e.w = Math.random() * 6.283; return e; };
    const dots = Array.from({ length: N }, () => born({}, true)); addEventListener("pointermove", e => { if (e.pointerType !== "touch") { qx = e.clientX / innerWidth * 2 - 1; qy = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
    const draw = t => {
      requestAnimationFrame(draw); const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; if (document.hidden) return;
      px += (qx - px) * .04; py += (qy - py) * .04; sky.style.setProperty("--px", px.toFixed(3)); sky.style.setProperty("--py", py.toFixed(3));
      x.clearRect(0, 0, W, H); x.globalCompositeOperation = "lighter";
      for (const e of dots) { e.age += dt; if (e.age > e.life) born(e); e.x += (e.u + Math.sin(e.age * .9 + e.w) * .006) * dt; e.y += e.v * dt; const k = Math.sin(Math.PI * e.age / e.life), f = k * (.62 + .38 * Math.sin(e.age * 5 + e.w * 3)), X = (e.x - px * .006 * e.s) * W, Y = (e.y - py * .006 * e.s) * H; x.globalAlpha = f * .16; x.fillStyle = warm; x.beginPath(); x.arc(X, Y, e.s * 3.4, 0, 6.283); x.fill(); x.globalAlpha = f * .9; x.fillStyle = spark; x.beginPath(); x.arc(X, Y, e.s * .8, 0, 6.283); x.fill(); }
    }; requestAnimationFrame(draw);
  }

  /* the picture that was clicked grows into the page it opens */
  document.addEventListener("click", e => {
    const a = e.target.closest(".line,.row,.hot-cover,.tile,a.sleeve"); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const from = wide.matches && box && index && index.contains(a) && a.dataset.big ? box : $("img", a); if (!from) return;
    $$(".face").forEach(f => f.style.viewTransitionName = "none"); from.style.viewTransitionName = "picture";
  });
  addEventListener("pageshow", e => { if (e.persisted) $$("[style*=view-transition-name]").forEach(x => x.style.viewTransitionName = ""); });

  /* release finder */
  const list = $(".releases .shelf"), field = $("#q"), who = $("#who");
  if (list) {
    const items = $$("li", list), all = $(".all"), none = $(".none"), count = $("[data-count]"), total = count.textContent; let open = !all;
    const run = () => {
      const words = field.value.toLowerCase().split(/\s+/).filter(Boolean), busy = words.length || who.value; let n = 0;
      items.forEach(t => { const f = t.dataset.find, ok = f.includes(who.value) && words.every(w => f.includes(w)); t.hidden = !ok; if (ok) n++; });
      list.classList.toggle("cut", !busy && !open); if (all) all.hidden = !!busy || open;
      none.hidden = n > 0; count.textContent = busy ? `${n} of ${total}` : total;
    };
    field.addEventListener("input", run); who.addEventListener("change", run);
    field.form.addEventListener("submit", e => { e.preventDefault(); field.blur(); });
    if (all) $("[data-all]").addEventListener("click", () => { open = true; run(); const a = $("a", items[24]); if (a) a.focus({ preventScroll: true }); });
    $("[data-reset]").addEventListener("click", () => { field.value = who.value = ""; run(); field.focus(); });
    if (field.value || who.value) run(); addEventListener("pageshow", e => { if (e.persisted || field.value || who.value) run(); });
  }

  /* pictures and clips */
  const light = $(".light"); let shown = [], at = 0;
  if (light) {
    const stage = $(".stage", light), steps = $$("[data-step]", light), make = (tag, set) => Object.assign(document.createElement(tag), set);
    const show = i => {
      at = i; const a = shown[i], d = a.dataset, name = $("img", a).alt; let x;
      if (d.yt) x = make("iframe", { src: `https://www.youtube-nocookie.com/embed/${d.yt}?autoplay=1&rel=0&start=${d.start || 0}`, allow: "autoplay; encrypted-media; fullscreen", title: name });
      else if (d.clip) x = make("video", { src: a.href, poster: d.clip, controls: true, autoplay: true, playsInline: true }), x.setAttribute("aria-label", name);
      else x = make("img", { src: a.href, alt: name });
      if (d.w) { x.width = d.w; x.height = d.h; } stage.replaceChildren(x);
      $("p", light).textContent = [d.cap, shown.length > 1 ? `${i + 1} of ${shown.length}` : ""].filter(Boolean).join(", "); steps.forEach(b => b.hidden = shown.length < 2);
    };
    const step = n => show((at + n + shown.length) % shown.length);
    $$(".frames").forEach(f => f.addEventListener("click", e => { const a = e.target.closest("a"); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); shown = $$("a", f); show(shown.indexOf(a)); light.showModal(); }));
    light.addEventListener("click", e => { const b = e.target.closest("[data-step]"); if (b) step(+b.dataset.step); else if (e.target === light || e.target.closest("[data-close]")) light.close(); });
    light.addEventListener("keydown", e => { if (e.target.closest("video") || shown.length < 2) return; if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); });
    light.addEventListener("close", () => { stage.replaceChildren(); const a = shown[at]; if (a && a.offsetParent) a.focus({ preventScroll: true }); });
  }
  $$("[data-rows]").forEach(b => b.addEventListener("click", () => { const l = b.parentNode.previousElementSibling, next = $$("li", l).find(x => !x.offsetParent); l.classList.remove("short"); b.parentNode.remove(); if (next) $("a", next).focus({ preventScroll: true }); }));
  $$("[data-read]").forEach(b => b.addEventListener("click", () => { b.parentNode.classList.add("open"); b.remove(); }));
  $$("[data-more]").forEach(b => b.addEventListener("click", () => { const l = b.parentNode.previousElementSibling, next = $$("a", l)[12]; l.classList.remove("cut"); b.parentNode.remove(); if (next) next.focus({ preventScroll: true }); }));

  /* booking and contact */
  const form = $(".letter");
  if (form) {
    const err = $(".err", form), send = $("[type=submit]", form), pick = form.elements.artist;
    if (pick && pick.options) { const chosen = () => { const o = pick.selectedOptions[0], side = $(".stage"); picture(o.dataset.big); side.classList.toggle("set", !!o.value); if (sky) sky.classList.toggle("guest", !!o.dataset.big); $(".who", side).textContent = o.value; $(".a", side).textContent = o.dataset.about || ""; }; pick.addEventListener("change", chosen); chosen(); addEventListener("pageshow", chosen); }
    const day = form.elements.date; if (day) { const set = () => day.parentNode.classList.toggle("empty", !day.value); day.addEventListener("input", set); day.addEventListener("change", set); addEventListener("pageshow", set); set(); }
    const kind = () => { const k = form.elements.kind.value; $$("[data-for]", form).forEach(x => { const on = x.dataset.for === k; x.hidden = !on; $$("input", x).forEach(i => { i.disabled = !on; i.required = on && "need" in i.dataset; }); }); if ($("#f-link", form)) form.elements.message.required = k !== "demo"; };
    form.addEventListener("change", kind); kind();
    form.addEventListener("submit", async e => {
      e.preventDefault(); err.hidden = true; send.disabled = true; send.textContent = "Sending";
      try {
        const r = await fetch(form.action, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.fromEntries(new FormData(form))) }), b = await r.json().catch(() => ({}));
        if (!r.ok) throw Error(b.error || "Something went wrong. Please try again.");
        form.hidden = true; const s = $(".sent"); s.hidden = false; s.scrollIntoView({ block: "center" });
      } catch (x) { err.textContent = x instanceof TypeError ? "No connection. Check your internet and try again." : x.message; err.hidden = false; }
      send.disabled = false; send.textContent = "Send message";
    });
  }
})();
