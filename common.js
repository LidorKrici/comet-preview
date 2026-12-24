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
  document.querySelectorAll(".yt").forEach(el => el.addEventListener("click", e => {
    if (e.metaKey || e.ctrlKey || el.dataset.on) return;
    e.preventDefault(); el.dataset.on = 1;
    const q = new URLSearchParams({ autoplay: 1, rel: 0 }); if (el.dataset.start) q.set("start", el.dataset.start);
    const f = document.createElement("iframe"); f.src = `https://www.youtube-nocookie.com/embed/${el.dataset.id}?${q}`; f.title = $(".cap", el).textContent; f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen"; f.allowFullscreen = true;
    $(".frame", el).replaceChildren(f);
  }));
})();

if ("serviceWorker" in navigator) navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {});
