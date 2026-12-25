/* Header, menu, radio and video behaviour, on every page. */
(() => {
  "use strict";
  const $ = (s, c = document) => c.querySelector(s);
  const radio = $(".radio"), panel = $("#radio-panel");
  if (radio) radio.addEventListener("click", () => {
    const open = panel.hidden;
    if (open && !panel.firstChild) panel.innerHTML = `<iframe src="${radio.dataset.src}" title="Comet Radio, official playlist on Spotify" allow="clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe>`;
    panel.hidden = !open; radio.setAttribute("aria-expanded", String(open));
  });
  const sheet = $(".sheet");
  $(".menu").addEventListener("click", () => sheet.showModal());
  sheet.addEventListener("click", e => { if (e.target.closest("[data-close],a")) sheet.close(); });
  document.querySelectorAll(".yt[data-src]").forEach(el => el.addEventListener("click", e => {
    if (e.metaKey || e.ctrlKey || el.dataset.on) return; e.preventDefault(); const file = el.dataset.kind === "file", f = document.createElement(file ? "video" : "iframe"); f.src = el.dataset.src; f.title = $(".cap", el).textContent;
    if (file) Object.assign(f, { controls: true, autoplay: true, playsInline: true }); else { f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen"; f.allowFullscreen = true; }
    if (!el.classList.contains("upright")) { el.dataset.on = 1; $(".frame", el).replaceChildren(f); return; }
    const d = document.createElement("dialog"), x = document.createElement("button"); d.className = "film"; x.className = "btn small"; x.textContent = "Close"; x.onclick = () => d.close(); d.onclick = q => q.target === d && d.close(); d.onclose = () => d.remove(); d.append(x, f); document.body.append(d); d.showModal(); // a phone video keeps its shape
  }));
})();

if ("serviceWorker" in navigator) navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {});
