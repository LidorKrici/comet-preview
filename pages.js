/* Inner pages: the large picture beside a list, the release finder, the photo viewer and the forms. No animation library here, so they open at once. */
(() => {
  "use strict";
  const $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => [...c.querySelectorAll(s)];

  /* the large picture follows the line under the pointer, the keyboard, or the chosen artist */
  const box = $(".stage-pic"), wide = matchMedia("(min-width:901px)"); let now = "";
  const picture = url => {
    if (!box || url === now) return; now = url || "";
    const drop = keep => $$("img", box).forEach(i => i !== keep && i.remove());
    if (!url) { drop(); box.classList.remove("on"); return; }
    const i = new Image(); i.alt = ""; i.src = url;
    i.decode().catch(() => {}).then(() => { if (now !== url) return; box.append(i); box.classList.add("on"); setTimeout(() => { if (now === url) drop(i); }, 260); });
  };
  const index = $(".index .list"), text = $(".stage-text");
  if (box) { const first = $("img", box); now = first ? first.getAttribute("src") : ""; box.classList.toggle("on", !!first); }
  if (box && index && !$(".letter", index)) {
    const look = e => { const a = e.target.closest("a[data-big],.line,.row"); if (!a || !wide.matches) return; picture(a.dataset.big); if (text && $(".gist", text)) { $(".a", text).textContent = a.dataset.about || $(".a", a).textContent; $(".gist", text).textContent = ($(".gist", a) || {}).textContent || ""; } };
    index.addEventListener("pointerover", look); index.addEventListener("focusin", look);
  }
  /* the picture that was clicked grows into the page it opens */
  document.addEventListener("click", e => {
    const a = e.target.closest(".line,.row,.hot-cover"); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const from = wide.matches && box && index && index.contains(a) && a.dataset.big ? box : $("img", a); if (!from) return;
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
  $$("[data-more]").forEach(b => b.addEventListener("click", () => { const l = b.parentNode.previousElementSibling, next = $$("a", l)[12]; l.classList.remove("cut"); b.parentNode.remove(); if (next) next.focus({ preventScroll: true }); }));

  /* booking and contact */
  const form = $(".letter");
  if (form) {
    const err = $(".err", form), send = $("[type=submit]", form), pick = form.elements.artist;
    if (pick) { const chosen = () => { const o = pick.selectedOptions[0], side = $(".stage"); picture(o.dataset.big); side.classList.toggle("set", !!o.value); $(".who", side).textContent = o.value; $(".a", side).textContent = o.dataset.about || ""; }; pick.addEventListener("change", chosen); chosen(); addEventListener("pageshow", chosen); }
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
