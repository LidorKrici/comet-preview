/* Inner pages: the release finder, the photo viewer and the booking form. No animation library here, so they open at once. */
(() => {
  "use strict";
  const $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => [...c.querySelectorAll(s)];

  /* release finder */
  const list = $(".releases .cards"), field = $("#q"), who = $("#who");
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

  /* the clicked picture grows into the page it opens */
  document.addEventListener("click", e => { const a = e.target.closest("a.card"); if (a && !e.ctrlKey && !e.metaKey) { $$(".main-art").forEach(f => f.style.viewTransitionName = "none"); $(".art", a).style.viewTransitionName = "cover"; } });
  addEventListener("pageshow", e => { if (e.persisted) $$(".art").forEach(a => a.style.viewTransitionName = ""); });

  /* photos */
  const light = $(".light");
  if (light) {
    $$(".frames button").forEach(b => b.addEventListener("click", () => { const i = $("img", light); i.src = b.dataset.full; i.alt = $("img", b).alt; $("p", light).textContent = b.dataset.cap; light.showModal(); }));
    light.addEventListener("click", e => { if (e.target === light || e.target.closest("[data-close]")) light.close(); });
    light.addEventListener("close", () => $("img", light).removeAttribute("src"));
  }

  /* booking */
  const form = $(".letter");
  if (form) {
    const err = $(".err", form), send = $("[type=submit]", form);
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
