/* Inner pages: the large picture beside a list, the release finder, the photo viewer and the forms. No animation library here, so they open at once. */
(() => {
  "use strict";
  const $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => [...c.querySelectorAll(s)];

  /* the large picture follows the line under the pointer, the keyboard, or the chosen artist */
  const box = $(".stage-pic"), wide = matchMedia("(min-width:901px)"); let now = "";
  /* the strongest colour of a photo that is not skin; black and white photos keep the red of the label */
  const room = $("main.artists"), shades = new Map(), shade = (img, cover) => {
    let s = shades.get(img.src);
    if (!s) {
      const N = 40, cv = document.createElement("canvas"), x = cv.getContext("2d", { willReadFrequently: true }), bins = Array.from({ length: 24 }, () => [0, 0, 0]); cv.width = cv.height = N; x.drawImage(img, 0, 0, N, N); const d = x.getImageData(0, 0, N, N).data; let all = 0;
      for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, hi = Math.max(r, g, b), lo = Math.min(r, g, b), v = hi - lo; if (v < .06) continue; const h = (hi === r ? (g - b) / v + 6 : hi === g ? (b - r) / v + 2 : (r - g) / v + 4) % 6 * 60, sat = v / (1 - Math.abs(hi + lo - 1) + 1e-6), skin = !cover && h > 8 && h < 46 && sat < .93, w = v * v * (skin ? .07 : 1); const q = bins[Math.min(23, h / 15 | 0)]; q[0] += w; q[1] += w * h; q[2] += w * Math.min(1, sat); all += w; }
      const top = bins.reduce((a, b) => (b[0] > a[0] ? b : a)); s = all / (N * N) < .0011 ? ["#c4201f", "#ff7a63"] : (() => { const h = top[1] / top[0], k = Math.max(.55, Math.min(.92, top[2] / top[0] * 1.15)); return [`hsl(${h.toFixed(0)} ${(k * 100).toFixed(0)}% 42%)`, `hsl(${h.toFixed(0)} ${(Math.max(.75, k) * 100).toFixed(0)}% ${h > 215 && h < 290 ? 76 : 68}%)`]; })();
      shades.set(img.src, s);
    }
    return s;
  };
  const paint = s => { room.style.setProperty("--glow", s ? s[0] : "#c4201f"); room.style.setProperty("--name", s ? s[1] : "#ff7a63"); };
  const tint = img => { if (room && img && img.naturalWidth) paint(shade(img)); };
  /* without a pointer, the room takes the colour of the artist in the middle of the screen, and every artist keeps their own */
  if (room && "IntersectionObserver" in window) {
    const own = async (a, then) => { const i = $("img", a); if (!i) return then(null); try { await i.decode(); then(shade(i)); } catch {} };
    const near = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting && !wide.matches) { near.unobserve(e.target); own(e.target, s => { if (s) $(".a", e.target).style.color = s[1]; }); } }), { rootMargin: "300px 0px" });
    const middle = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting && !wide.matches) own(e.target, paint); }), { rootMargin: "-46% 0px -46% 0px" });
    $$(".line", room).forEach(a => { near.observe(a); middle.observe(a); });
  }
  /* a second, floating copy of the photo; only where there is a real pointer and movement is welcome */
  let ghost = null, aura = null, gx = 0, gy = 0, tx = 0, ty = 0, turn = 0, busy = 0, leaving = 0;
  if (room && box && matchMedia("(hover:hover) and (pointer:fine)").matches && !matchMedia("(prefers-reduced-motion:reduce)").matches) { ghost = document.createElement("div"); ghost.className = "ghost"; ghost.setAttribute("aria-hidden", "true"); const m = $(".mark", box); if (m) ghost.append(m.cloneNode(true)); aura = document.createElement("div"); aura.className = "aura"; aura.setAttribute("aria-hidden", "true"); room.append(aura, ghost); }
  const drift = () => {
    gx += (tx - gx) * .085; gy += (ty - gy) * .085; turn += (Math.max(-5, Math.min(5, (tx - gx) * .03)) - turn) * .12;
    ghost.style.transform = `translate3d(${gx.toFixed(1)}px,${gy.toFixed(1)}px,0) translate(-50%,-50%) rotate(${turn.toFixed(2)}deg)`; aura.style.transform = `translate3d(${gx.toFixed(1)}px,${gy.toFixed(1)}px,0) translate(-50%,-50%)`; busy = requestAnimationFrame(drift);
  };
  const rise = (a, e) => {
    clearTimeout(leaving); const r = a.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, px = e && e.clientX ? e.clientX : x, py = e && e.clientY ? e.clientY : y, h = ghost.offsetHeight / 2;
    tx = x * .45 + px * .55; ty = Math.max(h * .82, Math.min(innerHeight - h * .82, y * .4 + py * .6));
    if (!room.classList.contains("hover")) { gx = tx; gy = ty + 70; turn = 0; const s = $(".stage"); s.style.setProperty("--up", box.offsetHeight + 18 + "px"); room.classList.add("hover"); }
    $$(".line.on", room).forEach(l => l !== a && l.classList.remove("on")); a.classList.add("on"); if (!busy) busy = requestAnimationFrame(drift);
  };
  const settle = () => { clearTimeout(leaving); leaving = setTimeout(() => { room.classList.remove("hover"); $$(".line.on", room).forEach(l => l.classList.remove("on")); leaving = setTimeout(() => { cancelAnimationFrame(busy); busy = 0; }, 500); }, 160); };
  /* behind the releases: the strongest colour of the cover on show; while scrolling on a phone, of the cover in the middle */
  const haze = $(".haze"), sky = $(".sky:not(.haze)"), lit = i => { try { haze.style.setProperty("--glow", shade(i, true)[0]); } catch {} };
  if (haze) {
    const h = $("img", haze); if (h) h.decode().then(() => lit(h)).catch(() => {});
    if ("IntersectionObserver" in window) { const mid = new IntersectionObserver(l => l.forEach(e => { if (!e.isIntersecting || wide.matches) return; const i = $(".pic img", e.target); if (i) i.decode().then(() => lit(i)).catch(() => {}); }), { rootMargin: "-46% 0px -46% 0px" }); $$(".releases .row").forEach(a => mid.observe(a)); }
  }
  const picture = url => {
    if (!box || url === now) return; now = url || "";
    const drop = keep => { $$("img", box).forEach(i => i !== keep && i.remove()); if (ghost) { const g = $$("img", ghost); g.forEach((i, n) => (!keep || n < g.length - 1) && i.remove()); } };
    if (!url) { drop(); box.classList.remove("on"); if (room) paint(null); return; }
    const i = new Image(); i.alt = ""; i.src = url;
    i.decode().catch(() => {}).then(() => { if (now !== url) return; box.append(i); box.classList.add("on"); tint(i); if (ghost) ghost.append(i.cloneNode()); if (haze) { lit(i); const h = i.cloneNode(), old = $$("img", haze); haze.append(h); setTimeout(() => old.forEach(x => x.remove()), 950); } setTimeout(() => { if (now === url) drop(i); }, 340); });
  };
  const index = $(".index .list"), text = $(".stage-text");
  if (box) { const first = $("img", box); now = first ? first.getAttribute("src") : ""; box.classList.toggle("on", !!first); if (first && ghost) ghost.append(first.cloneNode()); if (first && wide.matches) first.decode().then(() => tint(first)).catch(() => {}); }
  if (box && index && !$(".letter", index)) {
    const look = e => { const a = e.target.closest("a[data-big],.line,.row"); if (!a || !wide.matches) return; picture(a.dataset.big); if (text && $(".gist", text)) { $(".a", text).textContent = a.dataset.about || $(".a", a).textContent; $(".gist", text).textContent = ($(".gist", a) || {}).textContent || ""; } };
    index.addEventListener("pointerover", look); index.addEventListener("focusin", look);
    if (ghost) {
      index.addEventListener("pointermove", e => { const a = e.target.closest(".line"); if (a && wide.matches) rise(a, e); else settle(); });
      index.addEventListener("pointerleave", settle); addEventListener("scroll", () => { if (!$(".line:hover", room)) settle(); }, { passive: true });
      index.addEventListener("focusin", e => { const a = e.target.closest(".line"); if (a && wide.matches && a.matches(":focus-visible")) rise(a); }); index.addEventListener("focusout", settle);
    }
  }
  /* the sky: it leans a little with the pointer, and embers drift off the planet */
  if (sky && !matchMedia("(prefers-reduced-motion:reduce)").matches) {
    const cv = $("canvas", sky), x = cv.getContext("2d"), small = !wide.matches, from = sky.classList.contains("booking-sky") ? (small ? [.55, .22] : [.72, .5]) : (small ? [.6, .1] : [.78, .16]), N = small ? 34 : 90; let W = 0, H = 0, px = 0, py = 0, qx = 0, qy = 0, last = 0;
    const size = () => { W = cv.width = Math.round(sky.offsetWidth * .75); H = cv.height = Math.round(sky.offsetHeight * .75); }; size(); addEventListener("resize", size);
    const born = (e, old) => { const a = Math.random() * 6.283, r = .06 + Math.random() * .3; e.x = from[0] + Math.cos(a) * r * H / W; e.y = from[1] + Math.sin(a) * r; e.u = (Math.random() - .62) * .020; e.v = -.008 - Math.random() * .026; e.life = 5 + Math.random() * 8; e.age = old ? Math.random() * e.life : 0; e.s = .5 + Math.random() * Math.random() * 2.1; e.w = Math.random() * 6.283; return e; };
    const dots = Array.from({ length: N }, () => born({}, true)); addEventListener("pointermove", e => { if (e.pointerType !== "touch") { qx = e.clientX / innerWidth * 2 - 1; qy = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
    const draw = t => {
      requestAnimationFrame(draw); const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; if (document.hidden) return;
      px += (qx - px) * .04; py += (qy - py) * .04; sky.style.setProperty("--px", px.toFixed(3)); sky.style.setProperty("--py", py.toFixed(3));
      x.clearRect(0, 0, W, H); x.globalCompositeOperation = "lighter";
      for (const e of dots) { e.age += dt; if (e.age > e.life) born(e); e.x += (e.u + Math.sin(e.age * .9 + e.w) * .006) * dt; e.y += e.v * dt; const k = Math.sin(Math.PI * e.age / e.life), f = k * (.62 + .38 * Math.sin(e.age * 5 + e.w * 3)), X = (e.x - px * .006 * e.s) * W, Y = (e.y - py * .006 * e.s) * H; x.globalAlpha = f * .16; x.fillStyle = "#ff5a2a"; x.beginPath(); x.arc(X, Y, e.s * 3.4, 0, 6.283); x.fill(); x.globalAlpha = f * .9; x.fillStyle = "#ffc59a"; x.beginPath(); x.arc(X, Y, e.s * .8, 0, 6.283); x.fill(); }
    }; requestAnimationFrame(draw);
  }

  /* the picture that was clicked grows into the page it opens */
  document.addEventListener("click", e => {
    const a = e.target.closest(".line,.row,.hot-cover"); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const from = wide.matches && box && index && index.contains(a) && a.dataset.big ? (room && room.classList.contains("hover") ? ghost : box) : $("img", a); if (!from) return;
    $$(".face").forEach(f => f.style.viewTransitionName = "none"); from.style.viewTransitionName = "picture";
  });
  addEventListener("pageshow", e => { if (e.persisted) $$("[style*=view-transition-name]").forEach(x => x.style.viewTransitionName = ""); });

  /* release finder */
  const list = $(".releases .rows"), field = $("#q"), who = $("#who");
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
    if (all) $("[data-all]").addEventListener("click", () => { open = true; run(); const a = $("a", items[30]); if (a) a.focus({ preventScroll: true }); });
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
    if (pick) { const chosen = () => { const o = pick.selectedOptions[0], side = $(".stage"); picture(o.dataset.big); side.classList.toggle("set", !!o.value); if (sky) sky.classList.toggle("guest", !!o.dataset.big); $(".who", side).textContent = o.value; $(".a", side).textContent = o.dataset.about || ""; }; pick.addEventListener("change", chosen); chosen(); addEventListener("pageshow", chosen); }
    const day = form.elements.date; if (day) { const set = () => day.parentNode.classList.toggle("empty", !day.value); day.addEventListener("input", set); day.addEventListener("change", set); addEventListener("pageshow", set); set(); }
    const kind = () => { const k = form.elements.kind.value; $$("[data-for]", form).forEach(x => x.hidden = x.dataset.for !== k); };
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
