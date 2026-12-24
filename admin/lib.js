// Small helpers shared by the admin screens: server calls, messages, dialogs, pictures and drag sorting.
export const BASE = new URL("..", location.href).pathname.replace(/\/$/, "");
export const $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => [...c.querySelectorAll(s)];
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const pic = (ref, size = "s") => !ref ? "" : ref[0] === "a" ? `${BASE}/assets/covers/${ref.slice(2)}${size === "s" ? "-s" : ""}.webp` : `${BASE}/media/${ref.slice(2)}-${size}`;
export const node = html => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };

export class ApiError extends Error { constructor(m, s) { super(m); this.status = s; } }
export async function call(method, path, body) {
  const form = body instanceof FormData; let r;
  try { r = await fetch(`${BASE}/api/admin/${path}`, { method, headers: { "x-comet": "1", ...(body && !form ? { "content-type": "application/json" } : {}) }, body: body ? (form ? body : JSON.stringify(body)) : undefined }); }
  catch { throw new ApiError("אין חיבור לשרת. בדקו את האינטרנט ונסו שוב.", 0); }
  if (/^image\//.test(r.headers.get("content-type") || "")) return r.blob();
  const d = await r.json().catch(() => null); if (!r.ok || !d) throw new ApiError(d && d.error || "השרת לא ענה כמו שצריך. נסו שוב.", r.status); return d;
}

export function toast(text, { bad, action, run } = {}) {
  const t = node(`<div class="toast${bad ? " bad" : ""}"><span>${esc(text)}</span>${action ? `<button type="button">${esc(action)}</button>` : ""}</div>`);
  if (action) $("button", t).addEventListener("click", () => { t.remove(); run(); });
  const box = $(".toasts"), shown = () => box.matches(":popover-open");
  $$(".toast:not(:has(button))", box).forEach(x => x.remove()); box.append(t);
  if (shown()) box.hidePopover(); box.showPopover(); // opened last, so it sits above any open dialog
  setTimeout(() => { t.remove(); if (!box.children.length && shown()) box.hidePopover(); }, bad || action ? 8000 : 3200);
}
export function ask(title, text, yes, no = "ביטול") {
  return new Promise(done => {
    const d = node(`<dialog class="box-dialog"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="go"><button class="btn main" value="1">${esc(yes)}</button><button class="btn" value="">${esc(no)}</button></div></dialog>`);
    $$("button", d).forEach(b => b.addEventListener("click", () => d.close(b.value))); d.addEventListener("close", () => { d.remove(); done(d.returnValue === "1"); });
    document.body.append(d); d.showModal();
  });
}

/* ---------- pictures: turned, cropped and shrunk here, so any phone photo can be uploaded ---------- */
const draw = (img, size, box) => { const c = document.createElement("canvas"); c.width = size.w; c.height = size.h; const x = c.getContext("2d"); x.fillStyle = "#0b090b"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(img, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height); return c; };
const encode = c => new Promise(ok => c.toBlob(b => b && b.type === "image/webp" ? ok(b) : c.toBlob(ok, "image/jpeg", .88), "image/webp", .86));

function frame(img) {
  return new Promise(done => {
    const d = node(`<dialog class="box-dialog"><h2>איך לחתוך את התמונה?</h2><p>גוררים כדי להזיז, והמחוון מקרב.</p><div class="crop"><canvas width="800" height="800" tabindex="0" aria-label="אזור החיתוך. אפשר להזיז עם מקשי החצים"></canvas></div><input class="zoom" type="range" min="1" max="4" step="0.01" value="1" aria-label="קירוב"><div class="go"><button class="btn main" type="button" data-ok>שימוש בתמונה</button><button class="btn" type="button" data-no>ביטול</button></div></dialog>`);
    const c = $("canvas", d), x = c.getContext("2d"), z = $(".zoom", d), min = Math.min(img.width, img.height); let cx = img.width / 2, cy = img.height / 2, s = min;
    const paint = () => { s = min / z.value; cx = Math.min(img.width - s / 2, Math.max(s / 2, cx)); cy = Math.min(img.height - s / 2, Math.max(s / 2, cy)); x.drawImage(img, cx - s / 2, cy - s / 2, s, s, 0, 0, 800, 800); };
    let last = null; c.addEventListener("pointerdown", e => { last = e; c.setPointerCapture(e.pointerId); });
    c.addEventListener("pointermove", e => { if (!last) return; const k = s / c.clientWidth; cx -= (e.clientX - last.clientX) * k; cy -= (e.clientY - last.clientY) * k; last = e; paint(); });
    ["pointerup", "pointercancel"].forEach(t => c.addEventListener(t, () => last = null));
    c.addEventListener("keydown", e => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (m) { e.preventDefault(); cx += m[0] * s * .04; cy += m[1] * s * .04; paint(); } });
    z.addEventListener("input", paint); paint();
    $("[data-ok]", d).addEventListener("click", () => d.close("1")); $("[data-no]", d).addEventListener("click", () => d.close(""));
    d.addEventListener("close", () => { d.remove(); done(d.returnValue === "1" ? { x: cx - s / 2, y: cy - s / 2, w: s, h: s } : null); });
    document.body.append(d); d.showModal();
  });
}

/** File or blob in, saved picture out: { ref, w, h }, or null when cancelled. */
export async function upload(file, square) {
  let img; try { img = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new ApiError("הקובץ הזה לא נפתח כתמונה. אפשר להעלות JPG, PNG או WebP.", 0); }
  let box = { x: 0, y: 0, w: img.width, h: img.height };
  if (square) { const r = img.width / img.height, m = Math.min(img.width, img.height); if (r > .98 && r < 1.02) box = { x: (img.width - m) / 2, y: (img.height - m) / 2, w: m, h: m }; else if (!(box = await frame(img))) return null; }
  const fit = max => { const k = Math.min(1, max / Math.max(box.w, box.h)); return { w: Math.max(1, Math.round(box.w * k)), h: Math.max(1, Math.round(box.h * k)) }; };
  const L = fit(square ? 1200 : 2000), S = fit(square ? 480 : 800), form = new FormData();
  form.set("l", await encode(draw(img, L, box)), "l"); form.set("s", await encode(draw(img, S, box)), "s"); img.close();
  return { ref: (await call("POST", "media", form)).ref, w: S.w, h: S.h };
}
export function dropZone(el, input, take) {
  input.addEventListener("change", () => { const f = [...input.files]; input.value = ""; if (f.length) take(f); });
  ["dragenter", "dragover"].forEach(t => el.addEventListener(t, e => { e.preventDefault(); el.classList.add("over"); }));
  ["dragleave", "drop"].forEach(t => el.addEventListener(t, e => { e.preventDefault(); el.classList.remove("over"); }));
  el.addEventListener("drop", e => { const f = [...e.dataTransfer.files]; if (f.length) take(f); });
}

/* ---------- order by dragging the handle, or with the arrow keys on it ---------- */
export function sortable(box, done) {
  let item = null, before = ""; const ids = () => $$(":scope > [data-id]", box).map(x => +x.dataset.id), edge = 90, view = box.closest(".editor .body") || window; let raf = 0, py = 0;
  const end = () => { if (!item) return; cancelAnimationFrame(raf); item.classList.remove("drag"); document.body.classList.remove("sorting"); item = null; if (ids().join() !== before) done(ids()); };
  const roll = () => { if (!item) return; if (py < edge) view.scrollBy(0, -(edge - py) / 6); else if (py > innerHeight - edge) view.scrollBy(0, (py - innerHeight + edge) / 6); raf = requestAnimationFrame(roll); };
  box.addEventListener("pointerdown", e => { const g = e.target.closest(".grip"); if (!g || e.button) return; e.preventDefault(); g.focus({ preventScroll: true }); item = g.closest("[data-id]"); before = ids().join(); item.classList.add("drag"); document.body.classList.add("sorting"); py = e.clientY; g.setPointerCapture(e.pointerId); roll(); });
  box.addEventListener("pointermove", e => { if (!item) return; py = e.clientY; const o = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-id]"); if (!o || o === item || o.parentNode !== box) return; const all = [...box.children]; box.insertBefore(item, all.indexOf(item) < all.indexOf(o) ? o.nextSibling : o); });
  box.addEventListener("pointerup", end); box.addEventListener("pointercancel", end);
  let wait; box.addEventListener("keydown", e => {
    const g = e.target.closest(".grip"); if (!g) return; const it = g.closest("[data-id]"), up = e.key === "ArrowUp" || e.key === "ArrowRight", down = e.key === "ArrowDown" || e.key === "ArrowLeft"; if (!up && !down) return;
    e.preventDefault(); const o = up ? it.previousElementSibling : it.nextElementSibling; if (!o) return; box.insertBefore(it, up ? o : o.nextSibling); g.focus(); clearTimeout(wait); wait = setTimeout(() => done(ids()), 700);
  });
}

/* ---------- passwords never leave this device: a slow one-way key is derived here ---------- */
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
export const newSalt = () => hex(crypto.getRandomValues(new Uint8Array(16)));
export async function stretch(password, salt) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(password.normalize("NFKC")), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt: new TextEncoder().encode(salt) }, k, 256));
}
