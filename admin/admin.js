import { $, $$, ApiError, BASE, ask, call, dropZone, esc, newSalt, node, pic, sortable, stretch, toast, upload } from "./lib.js";
import { bubbles, hush, mailto, songs, view, waiting } from "./studio.js";

const app = $("#app"); let S = null, demo = false, find = "";
const GROUPS = { musicians: "מוזיקאים", djs: "DJs", art: "Art & Flow" }, ONE = { musicians: "מוזיקאי/ת", djs: "DJ", art: "Art & Flow" };
const SVC = { store: "חנות", beatport: "ביטפורט", soundcloud: "סאונדקלאוד", spotify: "ספוטיפיי" }, LINK = { instagram: "אינסטגרם", soundcloud: "סאונדקלאוד", spotify: "ספוטיפיי", beatport: "ביטפורט", youtube: "יוטיוב", facebook: "פייסבוק", website: "אתר אישי", presskit: "ערכת עיתונות" };
const EVERY = [["releases", "ריליסים"], ["artists", "אמנים"], ["gallery", "גלריה"], ["studio", "חדר האזנה"], ["messages", "הודעות"], ["site", "טקסטים וקישורים"], ["connections", "חיבורים"], ["account", "חשבון וגיבוי"]], EAR = [["studio", "חדר האזנה"], ["account", "החשבון שלי"]]; let TABS = EVERY;
const live = t => S[t].filter(x => !x.deleted_at), when = t => new Date(t).toLocaleDateString("he-IL", { day: "numeric", month: "long", year: "numeric" });
const oops = e => { if (e.status === 401 && S) { S = null; door(false); } toast(e instanceof ApiError ? e.message : "משהו השתבש. נסו שוב.", { bad: true }); if (!(e instanceof ApiError)) console.error(e); };
const busy = async (btn, text, job) => { const old = btn.textContent; btn.disabled = true; btn.textContent = text; try { return await job(); } finally { btn.disabled = false; btn.textContent = old; } };

/* ------------------------------------------------------------------ entrance */
async function start() {
  try {
    const st = await call("GET", "state"); demo = st.demo;
    if (st.user) { await load(); return; } door(st.setup);
  } catch (e) { app.innerHTML = `<div class="boot"><p>${esc(e.message)}</p><p><button class="btn" id="again">ניסיון נוסף</button></p></div>`; $("#again").onclick = start; }
}
function door(setup) {
  app.innerHTML = `<div class="door"><form><img src="${BASE}/assets/img/comet-logo.webp" alt="Comet Collective"><h1>${setup ? "הקמת הניהול" : "כניסה לניהול"}</h1>
    ${setup ? `<p class="soft">מזינים פעם אחת את קוד ההקמה שהתקבל בהתקנה, ובוחרים מייל וסיסמה לכניסה.</p><label class="f"><span>קוד הקמה</span><input name="code" required dir="ltr" autocomplete="off"></label><label class="f"><span>שם</span><input name="name" autocomplete="name" maxlength="80"></label>` : ""}
    <label class="f"><span>מייל</span><input name="email" type="email" required dir="ltr" autocomplete="username"></label>
    <label class="f"><span>סיסמה</span><input name="pw" type="password" required dir="ltr" ${setup ? 'minlength="10"' : ""} autocomplete="${setup ? "new" : "current"}-password">${setup ? "<small>לפחות 10 תווים.</small>" : ""}</label>
    <p class="err" role="alert" hidden></p><button class="btn main">${setup ? "יצירת הכניסה" : "כניסה"}</button>
    <button type="button" class="linky">${setup ? "כבר יש לי כניסה" : "שכחתי סיסמה"}</button></form></div>`;
  const f = $("form"), err = $(".err");
  $(".linky").onclick = () => { door(!setup); if (!setup) { $("h1").textContent = "סיסמה חדשה"; $(".soft").textContent = "קוד ההקמה מההתקנה מאפשר לבחור סיסמה חדשה לאותו מייל."; } };
  f.onsubmit = e => { e.preventDefault(); err.hidden = true; const v = Object.fromEntries(new FormData(f)); busy($(".btn.main", f), "רגע…", async () => {
    try {
      if (setup) { const salt = newSalt(); await call("POST", "setup", { code: v.code, name: v.name, email: v.email, salt, key: await stretch(v.pw, salt) }); }
      else { const { salt } = await call("POST", "salt", { email: v.email }); await call("POST", "login", { email: v.email, key: await stretch(v.pw, salt) }); }
      await load();
    } catch (x) { err.textContent = x.message; err.hidden = false; } }); };
}

/* ------------------------------------------------------------------ frame */
async function load() { S = await call("GET", "all"); TABS = S.user.role === "ear" ? EAR : EVERY; draw(); post(true); }
/* the listening room and the mail */
const pull = async () => { S = await call("GET", "all"); badges(); };
const counts = () => ({ messages: S.messages.filter(m => !m.deleted_at && !m.read && m.kind !== "demo").length, studio: waiting(S).length });
const badges = () => { for (const [k, n] of Object.entries(counts())) { const a = $(`.side nav a[href="#/${k}"]`); if (!a) continue; const b = $(".badge", a); if (b) n ? b.textContent = n : b.remove(); else if (n) a.insertAdjacentHTML("beforeend", `<span class="badge">${n}</span>`); } };
/** New letters are brought in while the panel is open. What is being written is never redrawn. */
async function post(quiet) {
  if (!S || S.google.state !== "ok" || demo) { if (quiet === false) toast("אין מיילים חדשים"); return; } let found = 0;
  try { for (let i = 0; i < 12; i++) { const r = await call("POST", "studio/mail", {}); found += r.found; if (!r.more) break; } } catch (e) { if (quiet === false) oops(e); if (e.status === 409) await pull().catch(() => {}); return; }
  if (found) { const typing = /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName) || $("dialog[open]") || location.hash.startsWith("#/studio/"); typing ? await pull() : await refresh(); toast(found === 1 ? "הגיע מייל חדש" : `הגיעו ${found} מיילים חדשים`); } else if (quiet === false) toast("אין מיילים חדשים");
}
setInterval(() => { if (S && document.visibilityState === "visible") post(true); }, 9e4);
const refresh = async () => { S = await call("GET", "all"); if (!unsaved()) draw(true); };
let guard = null, here = location.hash, listY = 0, nextFind = ""; const unsaved = () => !!(guard && guard());
addEventListener("beforeunload", e => { if (unsaved()) e.preventDefault(); });
const tab = () => { const t = location.hash.slice(2).split("/")[0]; return TABS.some(x => x[0] === t) ? t : TABS[0][0]; };
const sub = () => location.hash.slice(2).split("/")[1] || "";
addEventListener("hashchange", async () => {
  const to = location.hash, from = here; if (to === from || !S) { here = to; return; }
  if (unsaved()) { history.replaceState(null, "", from); if (!(await ask("לצאת בלי לשמור?", "השינויים שעשית כאן יימחקו.", "יציאה בלי שמירה", "חזרה לעריכה"))) return; guard = null; location.hash = to; return; }
  if (from === "#/artists") listY = scrollY; here = to; find = nextFind; nextFind = ""; draw(); scrollTo(0, to === "#/artists" && from.startsWith("#/artists/") ? listY : 0);
});
function draw(keep) {
  guard = null; here = location.hash;
  const now = tab(), y = scrollY, fresh = counts(); if (now !== "studio") hush();
  app.innerHTML = `<div class="frame">${demo ? '<p class="demo">גרסת הדגמה: אפשר לנסות הכול. השינויים נשמרים רק בדפדפן הזה.</p>' : ""}
    <aside class="side"><a class="logo" href="#/${TABS[0][0]}"><img src="${BASE}/assets/img/comet-logo.webp" alt="Comet Collective"></a>
      <nav aria-label="ניהול">${TABS.map(([k, t]) => `<a href="#/${k}"${k === now ? ' aria-current="page"' : ""}>${t}${fresh[k] ? `<span class="badge">${fresh[k]}</span>` : ""}</a>`).join("")}</nav>
      <div class="end"><a href="${BASE}/" target="_blank">לצפייה באתר</a>${demo ? '<button type="button" id="reset">איפוס ההדגמה</button>' : '<button type="button" id="out">יציאה</button>'}</div></aside><main></main></div>`;
  const nav = $(".side nav"), cur = $("[aria-current]", nav); if (nav.scrollWidth > nav.clientWidth) cur.scrollIntoView({ inline: "center", block: "nearest" });
  if ($("#out")) $("#out").onclick = async () => { await call("POST", "logout", {}).catch(() => {}); S = null; door(false); };
  if ($("#reset")) $("#reset").onclick = async () => { if (await ask("לאפס את ההדגמה?", "כל השינויים שעשית בדפדפן הזה יימחקו, והאתר יחזור למצב ההתחלתי.", "איפוס")) { await call("POST", "demo-reset", {}); await load(); } };
  document.title = `${TABS.find(t => t[0] === now)[1]} | ניהול Comet Collective`; VIEW[now]($("main")); if (keep) scrollTo(0, y);
}
const order = type => async ids => { try { await call("POST", `${type}/order`, { ids }); S[type].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); toast("הסדר נשמר"); } catch (e) { oops(e); draw(true); } };
async function remove(type, x, name) {
  await call("DELETE", `${type}/${x.id}`); await refresh();
  toast(`${name} הוסר מהאתר`, { action: "ביטול", run: async () => { try { await call("POST", `${type}/${x.id}/restore`, {}); await refresh(); } catch (e) { oops(e); } } });
}
const thumb = (ref, round) => ref ? `<img class="thumb${round ? " round" : ""}" src="${pic(ref)}" loading="lazy" alt="">` : `<span class="thumb${round ? " round" : ""}">אין תמונה</span>`;

const VIEW = {
  studio: m => view(m, { S: () => S, demo, boss: S.user.role !== "ear", sub, pull, refresh, oops, busy, badges, mail: () => post(false), release: r => editRelease(r) }),
  releases(m) {
    const list = live("releases"), now = list.find(r => r.current);
    m.innerHTML = `<div class="top"><h1>ריליסים</h1><button class="btn main" id="new">ריליס חדש</button></div>
      ${S.finds.length ? `<section class="finds"><h2>נמצאו ${S.finds.length === 1 ? "ריליס אחד שעוד לא באתר" : `${S.finds.length} ריליסים שעוד לא באתר`}</h2><ul>${S.finds.map(f => `<li data-find="${f.id}">${f.image ? `<img class="thumb" src="${esc(f.image)}" alt="" loading="lazy">` : ""}<div class="txt"><b dir="auto">${esc(f.title)}</b><span class="soft"><bdi>${esc(f.artist)}</bdi>, מ${SVC[f.service]}</span></div><button class="btn" data-add>הוספה לאתר</button><button class="btn quiet" data-hide>לא רלוונטי</button></li>`).join("")}</ul></section>` : ""}
      <div class="tools"><input type="search" placeholder="חיפוש לפי שם או אמן" aria-label="חיפוש ריליס" value="${esc(find)}"></div><ul class="rows"></ul><p class="soft" id="none" hidden>לא נמצא ריליס כזה.</p>`;
    const box = $(".rows", m), fill = () => {
      const q = find.toLowerCase().trim(), show = list.filter(r => `${r.title} ${r.artist}`.toLowerCase().includes(q)); $("#none", m).hidden = show.length > 0;
      box.innerHTML = show.map(r => `<li class="row${r.visible ? "" : " off"}" data-id="${r.id}">${q ? "" : `<button class="grip" type="button" aria-label="שינוי המיקום של ${esc(r.title)}. חצים למעלה ולמטה"></button>`}<button class="open" type="button">${thumb(r.cover)}<span class="txt"><b dir="auto">${esc(r.title)}</b><span dir="auto">${esc(r.artist)}</span></span>${r === now ? '<span class="tag">ראשי בדף הבית</span>' : ""}${r.visible ? "" : '<span class="tag dim">מוסתר</span>'}<span class="has">${Object.entries(SVC).map(([k, t]) => `<i class="${r[k] ? "" : "no"}">${t}</i>`).join("")}</span></button></li>`).join("");
    }; fill();
    $("input", m).oninput = e => { find = e.target.value; fill(); }; $("#new", m).onclick = () => editRelease();
    box.onclick = e => { const o = e.target.closest(".open"); if (o) editRelease(list.find(r => r.id === +o.parentNode.dataset.id)); }; sortable(box, order("releases"));
    $$("[data-find]", m).forEach(li => { const f = S.finds.find(x => x.id === +li.dataset.find);
      $("[data-add]", li).onclick = e => busy(e.target, "מביא פרטים…", async () => editRelease({ title: f.title, artist: f.artist, date: f.date, [f.service]: f.url, visible: 1, cover: await bring(f.image) }, f)).catch(oops);
      $("[data-hide]", li).onclick = async () => { try { await call("PUT", `finds/${f.id}`, { state: "hidden" }); await refresh(); } catch (e) { oops(e); } }; });
  },
  artists(m) {
    const list = live("artists"), id = sub(); if (id === "new") return artistPage(m, null); if (id) { const a = list.find(x => x.id === +id); if (a) return artistPage(m, a); history.replaceState(null, "", "#/artists"); here = location.hash; }
    m.innerHTML = `<div class="top"><h1>אמנים</h1><a class="btn main" id="new" href="#/artists/new">אמן חדש</a></div>${Object.entries(GROUPS).map(([k, t]) => { const l = list.filter(a => a.grp === k); return `<section><div class="sec"><h2>${t}</h2><span class="soft">${l.length}</span></div>${l.length ? `<ul class="rows" data-g="${k}">${l.map(a => { const n = Object.keys(a.links).length; return `<li class="row${a.visible ? "" : " off"}" data-id="${a.id}"><button class="grip" type="button" aria-label="שינוי המיקום של ${esc(a.name)}. חצים למעלה ולמטה"></button><a class="open" href="#/artists/${a.id}">${thumb(a.photo, true)}<span class="txt"><b dir="auto">${esc(a.name)}</b><span>${[a.bio ? "יש טקסט" : "חסר טקסט", n ? (n === 1 ? "קישור אחד" : `${n} קישורים`) : "אין קישורים", a.works.length ? `${a.works.length} בגלריה` : ""].filter(Boolean).join(", ")}</span></span>${a.visible ? "" : '<span class="tag dim">מוסתר</span>'}<span class="edit" aria-hidden="true">עריכה</span></a></li>`; }).join("")}</ul>` : '<p class="soft">אין כאן אמנים כרגע, ולכן הקבוצה לא מוצגת באתר.</p>'}</section>`; }).join("")}`;
    $$(".rows", m).forEach(u => sortable(u, ids => order("artists")($$(".row", m).map(r => +r.dataset.id)) && ids));
  },
  gallery(m) {
    const list = live("gallery");
    m.innerHTML = `<div class="top"><h1>גלריה</h1></div><p class="soft">תמונות מאירועים, מאמנים ומאחורי הקלעים. ${list.length ? "גוררים כדי לשנות סדר." : "עמוד הגלריה והקישור אליו בתפריט מופיעים באתר ברגע שמעלים תמונה ראשונה."}</p>
      <label class="drop"><input type="file" accept="image/*" multiple><b>העלאת תמונות</b><span class="soft">אפשר לבחור כמה ביחד, או לגרור לכאן</span></label><ul class="grid">${list.map(g => `<li class="shot${g.visible ? "" : " off"}" data-id="${g.id}"><button class="open" type="button" aria-label="עריכת ${esc(g.caption || "תמונה")}"><img src="${pic(g.image)}" loading="lazy" alt=""><p>${g.visible ? "" : "מוסתר. "}${g.caption ? `<bdi>${esc(g.caption)}</bdi>` : '<span class="soft">בלי כיתוב</span>'}</p></button><button class="grip" type="button" aria-label="שינוי מיקום. מקשי החצים"></button></li>`).join("")}</ul>`;
    const zone = $(".drop", m), label = $("b", zone);
    dropZone(zone, $("input", zone), async files => { let n = 0, bad = 0; for (const f of files) { label.textContent = `מעלה תמונה ${++n} מתוך ${files.length}`; try { const u = await upload(f, false); await call("POST", "gallery", { image: u.ref, w: u.w, h: u.h, caption: "", visible: 1 }); } catch (e) { bad++; oops(e); } } if (n > bad) toast(n - bad === 1 ? "התמונה באתר" : `${n - bad} תמונות באתר`); await refresh().catch(oops); });
    $(".grid", m).onclick = e => { const o = e.target.closest(".open"); if (o) editShot(list.find(g => g.id === +o.parentNode.dataset.id)); }; sortable($(".grid", m), order("gallery"));
  },
  messages(m) {
    const KIND = { booking: "הזמנת אמן", demo: "שליחת מוזיקה", other: "פנייה", mail: "מייל" }, list = live("messages"), on = S.google.state === "ok", song = x => songs(S).find(t => t.message_id === x.id);
    m.innerHTML = `<div class="top"><h1>הודעות</h1>${on ? '<button class="btn" id="check">בדיקת מייל</button>' : ""}</div>${on || !list.length ? "" : `<p class="hintbar">${S.google.state === "error" ? "החיבור לחשבון הגוגל נעצר, ומיילים חדשים לא נכנסים." : "אחרי חיבור חשבון הגוגל של הלייבל, גם המיילים שלו ייכנסו לכאן והתשובות יֵצאו מכאן."} <a href="#/connections">למסך החיבורים</a></p>`}${list.length ? `<div class="rows">${list.map(x => `<details class="msg${x.read ? "" : " new"}" data-id="${x.id}"><summary><div class="txt"><b dir="auto">${esc(x.name)}</b><span>${KIND[x.kind] || KIND.other}${song(x) || x.artist || x.subject ? `: <bdi>${esc(song(x) ? song(x).title : x.artist || x.subject)}</bdi>` : ""}</span></div><span class="soft">${when(Math.max(x.created_at, x.last_at))}</span></summary>
      <div class="in"><dl><dt>מייל</dt><dd><bdi>${esc(x.email)}</bdi></dd>${x.event_date ? `<dt>תאריך האירוע</dt><dd>${when(x.event_date)}</dd>` : ""}${x.place ? `<dt>מקום</dt><dd><bdi>${esc(x.place)}</bdi>${x.setting ? `, ${x.setting === "indoor" ? "בפנים" : "בחוץ"}` : ""}</dd>` : x.setting ? `<dt>מקום</dt><dd>${x.setting === "indoor" ? "בפנים" : "בחוץ"}</dd>` : ""}${x.phone ? `<dt>טלפון</dt><dd><bdi><a class="linky" href="tel:${esc(x.phone.replace(/[^+\d]/g, ""))}">${esc(x.phone)}</a></bdi></dd>` : ""}</dl>${song(x) ? `<p><a class="linky" href="#/studio/${song(x).id}">השיר נמצא בחדר ההאזנה, ועונים עליו שם</a></p>` : ""}<ul class="talk">${bubbles(x, [])}</ul>${song(x) ? "" : `<form class="re"><textarea name="body" rows="4" dir="auto" maxlength="8000" placeholder="כתיבת תשובה" aria-label="תשובה"></textarea><div class="go"><button class="btn main">${on ? "שליחת התשובה" : "פתיחה בתוכנת המייל"}</button>${on ? `<span class="soft">מהכתובת <bdi>${esc(S.google.email)}</bdi></span>` : ""}</div></form>`}<button class="btn quiet bad" data-del>מחיקה</button></div></details>`).join("")}</div>` : '<div class="empty"><h2>אין הודעות כרגע</h2><p class="soft">כל מי שממלא באתר את טופס ההזמנה או פונה דרך עמוד Contact מופיע כאן.</p></div>'}`;
    if ($("#check", m)) $("#check", m).onclick = e => busy(e.target, "בודק…", () => post(false));
    $$(".msg", m).forEach(d => { const x = list.find(q => q.id === +d.dataset.id), re = $(".re", d), fill = l => { $(".talk", d).innerHTML = bubbles(x, l); };
      if (re) re.onsubmit = e => { e.preventDefault(); const text = re.elements.body.value; if (!text.trim()) return; busy($(".main", re), "שולח…", async () => { try { const subject = x.subject || `Comet Collective${x.artist ? `, ${x.artist}` : ""}`, r = await call("POST", "studio/reply", { message: x.id, subject, body: text, manual: !on }); if (!on) mailto(x.email, subject, text); re.reset(); fill(r.mails); toast(demo ? "נשמר. בהדגמה לא נשלח מייל אמיתי." : on ? "התשובה נשלחה" : "התשובה מוכנה בתוכנת המייל שלך"); } catch (z) { oops(z); } }); };
      d.ontoggle = async () => { if (d.open) call("GET", `studio/talk/${x.id}`).then(r => r.mails.length && fill(r.mails)).catch(() => {}); if (d.open && !x.read) { x.read = 1; d.classList.remove("new"); badges(); await call("PUT", `messages/${x.id}`, { read: true }).catch(oops); } };
      $("[data-del]", d).onclick = async () => { try { await call("PUT", `messages/${x.id}`, { read: true, deleted: true }); await refresh(); toast("ההודעה נמחקה", { action: "ביטול", run: async () => { await call("PUT", `messages/${x.id}`, { read: true }); await refresh(); } }); } catch (e) { oops(e); } }; });
  },
  site(m) {
    const t = (k, label, hint, area) => `<label class="f"><span>${label}</span>${area ? `<textarea name="${k}" rows="${area > 1 ? area : 3}" dir="auto">${esc(S.settings[k])}</textarea>` : `<input name="${k}" dir="auto" value="${esc(S.settings[k])}">`}${hint ? `<small>${hint}</small>` : ""}</label>`, u = (k, label, hint) => `<label class="f"><span>${label}</span><input name="${k}" dir="ltr" inputmode="url" value="${esc(S.settings[k])}">${hint ? `<small>${hint}</small>` : ""}</label>`;
    m.innerHTML = `<div class="top"><h1>טקסטים וקישורים</h1></div><form class="form" novalidate>
      <fieldset><legend>דף הבית</legend>${t("hero_text", "משפט הפתיחה", "", 1)}${t("about_title", "הכותרת הגדולה", "האותיות שלה עפות לעבר המסך, אז עדיף משפט קצר.")}${t("about_text", "הטקסט שמתחתיה", "", 1)}${t("roster_title", "כותרת האמנים")}</fieldset>
      <fieldset><legend>סרטונים</legend><div class="pair">${u("video1_url", "סרטון ראשי ביוטיוב", "אפשר לכלול זמן התחלה, למשל &amp;t=60")}${t("video1_title", "הכיתוב שלו")}</div><div class="pair">${u("video2_url", "סרטון נוסף")}${t("video2_title", "הכיתוב שלו")}</div></fieldset>
      <fieldset><legend>הזמנות</legend>${t("booking_text", "משפט ההזמנה בסוף דף הבית", "", 1)}<label class="f"><span>מייל שמוצג באתר</span><input name="booking_email" type="email" dir="ltr" value="${esc(S.settings.booking_email)}"><small>לא חובה. ההודעות מהטופס מגיעות לכאן גם בלי מייל.</small></label></fieldset>
      <fieldset><legend>עמוד Contact</legend>${t("contact_text", "ההנחיות לשליחת מוזיקה", "שורה ריקה פותחת פסקה חדשה. אם מוחקים את הטקסט, נשאר בעמוד רק הטופס.", 12)}</fieldset>
      <fieldset><legend>קישורים</legend><div class="pair">${u("store_url", "חנות המוזיקה")}${u("playlist", "הפלייליסט של Comet Radio", "קישור לפלייליסט ציבורי בספוטיפיי")}</div><div class="pair">${["instagram", "facebook", "youtube", "soundcloud", "beatport", "spotify"].map(k => u(k, LINK[k])).join("")}</div></fieldset>
      <p class="err" role="alert" hidden></p><div class="savebar"><button class="btn main">שמירת השינויים</button><span class="soft" id="state"></span></div></form>`;
    const f = $("form", m), err = $(".err", f); f.oninput = () => { $("#state", m).textContent = "יש שינויים שלא נשמרו"; };
    f.onsubmit = e => { e.preventDefault(); err.hidden = true; busy($(".btn.main", f), "שומר…", async () => { try { await call("PUT", "settings", Object.fromEntries(new FormData(f))); await refresh(); toast("נשמר ומופיע באתר"); } catch (x) { err.textContent = x.message; err.hidden = false; } }); };
  },
  connections(m) {
    const INFO = {
      spotify: { t: "ספוטיפיי", d: "משלים קישורי ספוטיפיי שחסרים בריליסים, ומציע ריליסים חדשים של אמנים שיש להם קישור לפרופיל ספוטיפיי.", need: "כדי לפתוח אפליקציה צריך חשבון Spotify Premium. שימוש של עסק עשוי לדרוש אישור נפרד מספוטיפיי.",
        steps: ['נכנסים אל <code>developer.spotify.com/dashboard</code> עם חשבון הספוטיפיי.', `לוחצים <code>Create app</code>, נותנים שם ותיאור, ובשדה <code>Redirect URI</code> כותבים <code>${esc(location.origin)}/admin/</code>.`, "מסמנים <code>Web API</code>, מאשרים ושומרים.", "נכנסים להגדרות האפליקציה ומעתיקים לכאן את <code>Client ID</code> ואת <code>Client secret</code>."], extra: ["label", "שם הלייבל כמו שהוא רשום בספוטיפיי", "Comet"] },
      soundcloud: { t: "סאונדקלאוד", d: "קורא את כל האלבומים והטראקים בפרופיל של הלייבל, משלים קישורים חסרים ומציע ריליסים חדשים.", need: "סאונדקלאוד נותנים מפתחות רק למנויי Artist Pro.",
        steps: ["נכנסים אל <code>soundcloud.com/you/apps</code> עם חשבון הלייבל.", "לוחצים <code>Register a new application</code> ונותנים שם.", "מעתיקים לכאן את <code>Client ID</code> ואת <code>Client Secret</code>."], extra: ["profile", "כתובת הפרופיל", "https://soundcloud.com/comet-collective"] },
      beatport: { t: "ביטפורט", d: "קורא את הקטלוג של הלייבל, משלים קישורים חסרים ומציע ריליסים חדשים.", need: "ביטפורט נותנים גישה רק לשותפים שהם אישרו. החיבור כאן מוכן ויתחיל לעבוד כשיתקבלו מפתחות.",
        steps: ["פונים לביטפורט דרך <code>partnerportal.beatport.com</code> או דרך המפיץ, ומבקשים גישת API לקטלוג של הלייבל.", "כשמתקבלים <code>Client ID</code> ו־<code>Client Secret</code>, מדביקים אותם כאן."], extra: ["label_id", "מספר הלייבל", "101053"] } };
    const g = S.google, back = `${location.origin}/api/google/callback`, G = `<section class="svc" data-g><div class="sec"><h2>ג׳ימייל וגוגל דרייב</h2><span class="state ${g.state === "ok" ? "ok" : g.state === "error" ? "error" : ""}">${{ ok: "מחובר", error: "יש בעיה", keys: "נשאר לאשר בגוגל", off: "לא מחובר" }[g.state]}</span></div><p>החשבון של הלייבל. מיילים שמגיעים אליו נכנסים להודעות ולחדר ההאזנה, תשובות יוצאות ממנו, ושירים גדולים שמעלים כאן נשמרים בדרייב שלו.</p>${g.message ? `<p class="err" style="margin-top:12px">${esc(g.message)}</p>` : ""}
      ${g.state === "ok" ? `<p class="soft">מחובר ל־<bdi>${esc(g.email)}</bdi>${g.synced_at ? `. בדיקה אחרונה: ${new Date(g.synced_at).toLocaleString("he-IL", { dateStyle: "medium", timeStyle: "short" })}` : ""}</p>` : ""}${demo ? '<p class="soft">בהדגמה מוצג חשבון לדוגמה, ולא נשלח שום מייל.</p>' : `<div class="go">${g.state === "off" ? "" : `<a class="btn${g.state === "ok" ? "" : " main"}" href="${BASE}/api/admin/google/start">${g.state === "ok" ? "חיבור חשבון אחר" : "חיבור חשבון הגוגל"}</a><button class="btn quiet bad" data-goff>ניתוק</button>`}</div>`}
      <details${g.state === "off" && !demo ? " open" : ""}><summary>${g.state === "off" ? "איך מחברים, פעם אחת" : "החלפת המפתחות"}</summary><ol><li>נכנסים אל <code>console.cloud.google.com</code> עם חשבון הגוגל של הלייבל, ופותחים פרויקט חדש בשם <code>Comet</code>.</li><li>תחת <code>APIs &amp; Services</code>, <code>Library</code>, מפעילים את <code>Gmail API</code> ואת <code>Google Drive API</code>.</li><li>תחת <code>OAuth consent screen</code> בוחרים <code>External</code>, ממלאים שם ומייל, ובסוף לוחצים <code>Publish app</code>. בלי הלחיצה הזאת גוגל מנתק את החיבור כל שבוע.</li><li>תחת <code>Clients</code> יוצרים לקוח מסוג <code>Web application</code>, ובשדה <code>Authorized redirect URIs</code> מדביקים: <code>${esc(back)}</code></li><li>מעתיקים לכאן את <code>Client ID</code> ואת <code>Client secret</code>, שומרים, ולוחצים על חיבור חשבון הגוגל.</li><li>גוגל מציג אזהרה שהאפליקציה לא מאומתת, כי היא פרטית שלכם. לוחצים <code>Advanced</code>, ממשיכים, ומסמנים את כל ההרשאות.</li></ol>${demo ? "" : '<form class="form" id="gkeys"><label class="f"><span>Client ID</span><input name="id" dir="ltr" autocomplete="off" required></label><label class="f"><span>Client secret</span><input name="secret" type="password" dir="ltr" autocomplete="off" required><small>נשמר מוצפן, ולא מוצג שוב.</small></label><div><button class="btn main">שמירת המפתחות</button></div></form>'}</details></section>`;
    m.innerHTML = `<div class="top"><h1>חיבורים</h1></div>${G}<h2 class="apart">שירותי המוזיקה</h2><p class="soft">גם בלי מפתחות: מדביקים קישור לריליס במסך „ריליס חדש”, והפרטים שהשירות מפרסם מתמלאים לבד. עם מפתחות, האתר בודק בעצמו פעם ביום מה חדש. שום דבר לא עולה לאתר בלי אישור שלך.</p>${Object.entries(INFO).map(([k, i]) => { const c = S.connections.find(x => x.service === k), st = !c ? "לא מחובר" : c.status === "error" ? "יש בעיה" : "מחובר"; return `<section class="svc" data-s="${k}"><div class="sec"><h2>${i.t}</h2><span class="state ${c ? c.status : ""}">${st}</span></div><p>${i.d}</p><p class="soft">${i.need}</p>${c && c.message ? `<p class="err" style="margin-top:12px">${esc(c.message)}</p>` : ""}${c && c.synced_at ? `<p class="soft">בדיקה אחרונה: ${new Date(c.synced_at).toLocaleString("he-IL", { dateStyle: "medium", timeStyle: "short" })}</p>` : ""}
      ${c ? '<div class="go"><button class="btn main" data-sync>בדיקה עכשיו</button><button class="btn quiet bad" data-off>ניתוק</button></div>' : ""}<details${c && c.status === "error" ? " open" : ""}><summary>${c ? "החלפת המפתחות" : "איך מחברים"}</summary><ol>${i.steps.map(s => `<li>${s}</li>`).join("")}</ol><form class="form"><label class="f"><span>Client ID</span><input name="id" dir="ltr" autocomplete="off" ${c ? "" : "required"}></label><label class="f"><span>Client Secret</span><input name="secret" type="password" dir="ltr" autocomplete="off" ${c ? 'placeholder="שמור. ממלאים רק כדי להחליף"' : "required"}><small>נשמר מוצפן, ולא מוצג שוב.</small></label><label class="f"><span>${i.extra[1]}</span><input name="${i.extra[0]}" dir="ltr" value="${esc(c ? c.config[i.extra[0]] : i.extra[2])}"></label><div><button class="btn main">שמירה ובדיקת החיבור</button></div></form></details></section>`; }).join("")}`;
    if ($("#gkeys", m)) $("#gkeys", m).onsubmit = e => { e.preventDefault(); busy($("#gkeys .btn", m), "שומר…", async () => { try { await call("PUT", "google", Object.fromEntries(new FormData($("#gkeys", m)))); await refresh(); toast("המפתחות נשמרו. עכשיו לוחצים על חיבור חשבון הגוגל."); } catch (z) { oops(z); } }); };
    if ($("[data-goff]", m)) $("[data-goff]", m).onclick = async () => { if (await ask("לנתק את חשבון הגוגל?", "מיילים חדשים לא ייכנסו יותר לאתר, ושירים ששמורים בדרייב לא יתנגנו כאן עד שמחברים מחדש.", "ניתוק")) try { await call("DELETE", "google"); await refresh(); } catch (z) { oops(z); } };
    $$(".svc[data-s]", m).forEach(x => { const k = x.dataset.s, f = $("form", x), sync = $("[data-sync]", x), off = $("[data-off]", x);
      f.onsubmit = e => { e.preventDefault(); busy($(".btn", f), "מתחבר…", async () => { try { await call("PUT", `connections/${k}`, Object.fromEntries(new FormData(f))); toast(`${INFO[k].t} מחובר`); } catch (z) { oops(z); } await refresh().catch(oops); }); };
      if (off) off.onclick = async () => { if (await ask(`לנתק את ${INFO[k].t}?`, "המפתחות יימחקו מהאתר. הריליסים והקישורים שכבר נוספו יישארו.", "ניתוק")) { try { await call("DELETE", `connections/${k}`); await refresh(); } catch (e) { oops(e); } } };
      if (sync) sync.onclick = async () => { sync.disabled = true; let seen = 0, filled = 0; try { for (let i = 0; i < 80; i++) { const r = await call("POST", `connections/${k}/sync`, { start: i === 0 }); seen += r.seen; filled += r.filled; sync.textContent = `נבדקו ${seen}`; if (r.done) break; } await refresh(); toast(`${filled ? `הושלמו ${filled} קישורים. ` : ""}${S.finds.length ? `${S.finds.length} הצעות מחכות במסך הריליסים` : "אין ריליסים חדשים"}`); } catch (e) { oops(e); await refresh().catch(() => {}); } }; });
  },
  account(m) {
    const ear = S.user.role === "ear", bell = demo ? "" : `<section><h2>התראות</h2><label class="check" style="margin-top:8px"><input type="checkbox" id="bell"${S.user.notify ? " checked" : ""}>לשלוח לי מייל כשמחכה שיר חדש</label><p class="soft">${S.google.state === "ok" ? "" : "יתחיל לעבוד אחרי שחשבון הגוגל של הלייבל מחובר."}</p></section>`;
    const gone = ear ? [] : ["releases", "artists", "gallery", "messages", "tracks"].flatMap(t => S[t].filter(x => x.deleted_at).map(x => ({ t, x }))).sort((a, b) => b.x.deleted_at - a.x.deleted_at), T = { releases: "ריליס", artists: "אמן", gallery: "תמונה", messages: "הודעה", tracks: "שיר" };
    m.innerHTML = `<div class="top"><h1>${ear ? "החשבון שלי" : "חשבון וגיבוי"}</h1></div>
      ${bell}<section${ear ? " hidden" : ""}><h2>מי יכול להיכנס</h2><ul class="rows" style="margin:12px 0 16px">${S.users.map(u => `<li class="row"><div class="open"><span class="txt"><b><bdi>${esc(u.name || u.email)}</bdi></b><span><bdi>${esc(u.email)}</bdi></span></span>${u.role === "ear" ? '<span class="tag dim">חדר האזנה בלבד</span>' : ""}${u.id === S.user.id ? '<span class="tag dim">זה החשבון שלך</span>' : `<button class="btn quiet bad" data-user="${u.id}">הסרה</button>`}</div></li>`).join("")}</ul>${demo ? "" : `<details class="svc" style="padding:0;border:0"><summary>הוספת אדם</summary><form class="form" id="add"><div class="pair"><label class="f"><span>שם</span><input name="name" maxlength="80"></label><label class="f"><span>מייל</span><input name="email" type="email" required dir="ltr" autocomplete="off"></label></div><label class="f"><span>סיסמה ראשונית</span><input name="pw" type="password" required minlength="10" dir="ltr" autocomplete="new-password"><small>לפחות 10 תווים. כדאי להחליף אותה בכניסה הראשונה.</small></label><div role="radiogroup" aria-label="מה מותר"><span class="f"><span>מה מותר</span></span><div class="seg"><label><input type="radio" name="role" value="admin" checked><span>לנהל את כל האתר</span></label><label><input type="radio" name="role" value="ear"><span>חדר האזנה בלבד</span></label></div></div><div><button class="btn main">הוספה</button></div></form></details>`}</section>
      ${demo ? "" : `<section><h2>החלפת סיסמה</h2><form class="form" id="pw" style="margin-top:12px"><div class="pair"><label class="f"><span>הסיסמה הנוכחית</span><input name="old" type="password" required dir="ltr" autocomplete="current-password"></label><label class="f"><span>סיסמה חדשה</span><input name="pw" type="password" required minlength="10" dir="ltr" autocomplete="new-password"></label></div><div><button class="btn">החלפת הסיסמה</button></div></form></section>`}
      <section${ear ? " hidden" : ""}><h2>גיבוי</h2><p class="soft" style="margin:6px 0 14px;max-width:68ch">קובץ אחד עם כל הטקסטים, האמנים, הריליסים והקישורים. התמונות נשארות באתר ולא נכללות בקובץ.</p><button class="btn" id="save">הורדת גיבוי</button></section>
      <section${ear ? " hidden" : ""}><h2>סל המחזור</h2>${gone.length ? `<ul class="rows" style="margin-top:12px">${gone.map(({ t, x }, i) => `<li class="row"><div class="open">${t === "messages" || t === "tracks" ? "" : thumb(x.cover || x.photo || x.image)}<span class="txt"><b><bdi>${esc(x.title || x.name || x.caption || "בלי שם")}</bdi></b><span>${T[t]}</span></span><button class="btn" data-back="${i}">שחזור</button><button class="btn quiet bad" data-kill="${i}">מחיקה לתמיד</button></div></li>`).join("")}</ul>` : '<p class="soft" style="margin-top:6px">הסל ריק. מה שמוחקים מחכה כאן, ואפשר להחזיר.</p>'}</section>`;
    $("#save", m).onclick = () => { const { releases, artists, gallery, settings, messages, tracks, reviews } = S, a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ saved: new Date().toISOString(), releases, artists, gallery, settings, messages, tracks, reviews }, null, 1)], { type: "application/json" })); a.download = `comet-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
    $$("[data-back]", m).forEach(b => b.onclick = async () => { const { t, x } = gone[b.dataset.back]; try { t === "messages" ? await call("PUT", `messages/${x.id}`, { read: true }) : await call("POST", `${t === "tracks" ? "studio/tracks" : t}/${x.id}/restore`, {}); await refresh(); toast("שוחזר"); } catch (e) { oops(e); } });
    $$("[data-kill]", m).forEach(b => b.onclick = async () => { const { t, x } = gone[b.dataset.kill]; if (await ask("למחוק לתמיד?", `„${x.title || x.name || x.caption || "הפריט"}” יימחק ולא יהיה אפשר לשחזר אותו.`, "מחיקה לתמיד")) try { await call("DELETE", `${t === "tracks" ? "studio/tracks" : t}/${x.id}?forever=1`); await refresh(); } catch (e) { oops(e); } });
    $$("[data-user]", m).forEach(b => b.onclick = async () => { const u = S.users.find(q => q.id === +b.dataset.user); if (await ask("להסיר את הגישה?", `${u.name || u.email} לא יוכל להיכנס יותר לניהול.`, "הסרה")) try { await call("DELETE", `users/${u.id}`); await refresh(); } catch (e) { oops(e); } });
    const add = $("#add", m), pw = $("#pw", m); if ($("#bell", m)) $("#bell", m).onchange = async e => { try { await call("PUT", "studio/me", { notify: e.target.checked }); S.user.notify = e.target.checked ? 1 : 0; toast(e.target.checked ? "יישלח אליך מייל על שירים חדשים" : "לא יישלחו אליך מיילים"); } catch (x) { oops(x); } };
    if (add) add.onsubmit = e => { e.preventDefault(); const v = Object.fromEntries(new FormData(add)); busy($(".btn", add), "מוסיף…", async () => { try { const salt = newSalt(); await call("POST", "users", { name: v.name, email: v.email, role: v.role, salt, key: await stretch(v.pw, salt) }); await refresh(); toast("נוסף. אפשר למסור את המייל והסיסמה."); } catch (x) { oops(x); } }); };
    if (pw) pw.onsubmit = e => { e.preventDefault(); const v = Object.fromEntries(new FormData(pw)); busy($(".btn", pw), "מחליף…", async () => { try { const { salt: old } = await call("POST", "salt", { email: S.user.email }), salt = newSalt(); await call("POST", "password", { old: await stretch(v.old, old), salt, key: await stretch(v.pw, salt) }); pw.reset(); toast("הסיסמה הוחלפה"); } catch (x) { x.status === 401 ? toast(x.message, { bad: true }) : oops(x); } }); };
  },
};

/* ------------------------------------------------------------------ editors */
const bring = async url => { if (!url) return ""; try { const u = await upload(await call("POST", "image", { url }), true); return u ? u.ref : ""; } catch { toast("את התמונה לא הצלחתי להביא. אפשר להעלות אותה ידנית.", { bad: true }); return ""; } };

/** One side sheet for every kind of item. `make` returns the fields, `read` the values to send. */
function editor({ title, body, item, type, name, view, onOpen, read, after }) {
  const d = node(`<dialog class="editor" aria-label="${esc(title)}"><form novalidate><header><h2>${esc(title)}</h2><button class="btn quiet" type="button" data-x>סגירה</button></header><div class="body">${body}<p class="err" role="alert" hidden></p></div><footer><button class="btn main">שמירה</button>${view ? `<a class="btn" href="${view}" target="_blank">לצפייה באתר</a>` : ""}${item && item.id ? '<button class="btn quiet bad" type="button" data-del>מחיקה</button>' : ""}</footer></form></dialog>`);
  const f = $("form", d), err = $(".err", d), snap = () => JSON.stringify(read(f)); let first = "", done = false;
  const leave = async () => { if (done || snap() === first || await ask("לסגור בלי לשמור?", "השינויים שעשית כאן יימחקו.", "סגירה בלי שמירה", "חזרה לעריכה")) { done = true; d.close(); } };
  $("[data-x]", d).onclick = leave; d.oncancel = e => { e.preventDefault(); leave(); }; d.onclose = () => d.remove(); d.onclick = e => { if (e.target === d && e.clientX > d.getBoundingClientRect().right) leave(); };
  f.onsubmit = e => { e.preventDefault(); err.hidden = true; busy($("footer .main", d), "שומר…", async () => { try { await call(item && item.id ? "PUT" : "POST", item && item.id ? `${type}/${item.id}` : type, read(f)); if (after) await after(); done = true; d.close(); await refresh(); toast("נשמר ומופיע באתר"); } catch (x) { if (x.status === 401) return oops(x); err.textContent = x.message; err.hidden = false; err.scrollIntoView({ block: "center" }); if (!(x instanceof ApiError)) console.error(x); } }); };
  if ($("[data-del]", d)) $("[data-del]", d).onclick = async () => { try { done = true; d.close(); await remove(type, item, name); } catch (x) { oops(x); } };
  document.body.append(d); d.showModal(); if (onOpen) onOpen(d, f); first = snap(); return d;
}
const picture = (label, ref) => `<label class="pic${ref ? " has-img" : ""}">${label ? `<span>${label}</span>` : ""}<input type="file" accept="image/*" aria-label="${label || "תמונה"}"><input type="hidden" name="image" value="${esc(ref || "")}"><span class="box">${ref ? `<img src="${pic(ref)}" alt="">` : "בחירת תמונה,<br>או גרירה לכאן"}</span></label>`;
function setPicture(el, ref) { $("[name=image]", el).value = ref; $("[name=image]", el).dispatchEvent(new Event("input", { bubbles: true })); el.classList.toggle("has-img", !!ref); $(".box", el).innerHTML = ref ? `<img src="${pic(ref)}" alt="">` : "בחירת תמונה,<br>או גרירה לכאן"; }
function wirePicture(d) { const el = $(".pic", d); dropZone(el, $("[type=file]", el), async ([f]) => { el.classList.add("busy"); try { const u = await upload(f, true); if (u) setPicture(el, u.ref); } catch (e) { oops(e); } el.classList.remove("busy"); }); }
const url = (k, label, v) => `<label class="f"><span>${label}</span><input name="${k}" dir="ltr" inputmode="url" autocomplete="off" value="${esc(v || "")}"></label>`;
const check = (k, label, on) => `<label class="check"><input type="checkbox" name="${k}"${on ? " checked" : ""}>${label}</label>`;
const val = (f, k) => f.elements[k].value, on = (f, k) => f.elements[k].checked;

function editRelease(r = null, suggestion) {
  const x = r || { visible: 1 }, isNew = !x.id, lead = live("releases").find(q => q.current), leads = date => !lead || !lead.date || !date || date >= lead.date;
  if (isNew && x.current === undefined) x.current = leads(x.date) ? 1 : 0; // a new release goes to the front by itself, an old one that was missing does not
  editor({ title: isNew ? "ריליס חדש" : x.title, item: x, type: "releases", name: x.title, view: x.id && x.visible ? `${BASE}/releases/${x.slug}` : "", after: suggestion ? () => call("PUT", `finds/${suggestion.id}`, { state: "added" }) : null,
    body: `${isNew && !suggestion ? '<div class="paste"><label class="f"><span>יש כבר קישור?</span><input id="paste" dir="ltr" inputmode="url" placeholder="https://"><small>מספוטיפיי, מסאונדקלאוד או מביטפורט. הפרטים יתמלאו לבד, ואפשר לתקן אותם.</small></label><div><button class="btn" type="button" id="pull">מילוי מהקישור</button></div></div>' : ""}
      <label class="f"><span>שם הריליס</span><input name="title" dir="auto" maxlength="200" value="${esc(x.title)}"></label><label class="f"><span>אמן</span><input name="artist" dir="auto" maxlength="200" list="names" value="${esc(x.artist)}"><small>כמה אמנים מפרידים עם &amp;. שם שזהה לאמן באתר מקשר ביניהם לבד.</small></label><datalist id="names">${live("artists").map(a => `<option value="${esc(a.name)}">`).join("")}</datalist>
      ${picture("עטיפה", x.cover)}<label class="f"><span>תאריך יציאה</span><input name="date" type="date" value="${esc(x.date && x.date.length === 4 ? x.date + "-01-01" : x.date || "")}"></label>
      ${url("store", "קישור לחנות", x.store)}${url("beatport", "קישור לביטפורט", x.beatport)}${url("soundcloud", "קישור לסאונדקלאוד", x.soundcloud)}${url("spotify", "קישור לספוטיפיי", x.spotify)}
      <div>${check("current", "הריליס הראשי בדף הבית", x.current)}${check("visible", "מוצג באתר", x.visible)}${isNew ? '<p class="soft">ריליס חדש מסומן מראש כראשי. כשמוסיפים ריליס ישן, הסימון יורד לבד לפי תאריך היציאה.</p>' : ""}</div>`,
    read: f => ({ title: val(f, "title"), artist: val(f, "artist"), cover: val(f, "image"), date: val(f, "date"), store: val(f, "store"), beatport: val(f, "beatport"), soundcloud: val(f, "soundcloud"), spotify: val(f, "spotify"), current: on(f, "current"), visible: on(f, "visible") }),
    onOpen(d, f) {
      wirePicture(d); let own = false; const auto = () => { if (isNew && !own) f.elements.current.checked = leads(val(f, "date")); }; f.elements.current.addEventListener("change", () => { own = true; }); f.elements.date.addEventListener("change", auto);
      const go = $("#pull", d); if (!go) return; const inp = $("#paste", d);
      const pull = () => busy(go, "מביא פרטים…", async () => { try { const p = await call("POST", "lookup", { url: inp.value }); if (p.title) f.elements.title.value = p.title; if (p.artist) f.elements.artist.value = p.artist; if (p.date) f.elements.date.value = p.date.length === 10 ? p.date : ""; auto(); f.elements[p.service].value = p.url; if (p.image) { const ref = await bring(p.image); if (ref) setPicture($(".pic", d), ref); } toast([!p.title && "שם", !p.artist && "אמן", !p.image && "עטיפה"].filter(Boolean).length ? `נשאר להשלים: ${[!p.title && "שם", !p.artist && "אמן", !p.image && "עטיפה"].filter(Boolean).join(", ")}` : "הפרטים מולאו"); } catch (e) { oops(e); } });
      go.onclick = pull; inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); pull(); } };
    } });
}
/* ------------------------------------------------------------------ one artist, one page */
const tube = u => (/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([\w-]{11})/.exec(u || "") || [])[1];
const words = s => ` ${String(s).toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `, creditedTo = name => { const n = words(name); return n.trim() ? live("releases").filter(r => words(r.artist).includes(n)) : []; };
const still = (w, size) => w.i ? pic(w.i, size) : `https://i.ytimg.com/vi/${tube(w.v)}/hqdefault.jpg`;

/** Pictures and clips of the artist. Nothing is saved until the page is saved. */
function wireWorks(m, get, set) {
  const box = $(".works .grid", m), zone = $(".works .drop", m), label = $("b", zone), inp = $("#clip", m), idle = label.textContent;
  const paint = () => { $("#works-n", m).textContent = get().length || ""; box.innerHTML = get().map((w, n) => { const what = w.v ? "סרטון" : "תמונה"; return `<li class="shot" data-id="${w.id}"><button class="open" type="button" data-edit="${w.id}" aria-label="עריכת ${what} ${n + 1}"><img src="${esc(still(w))}" loading="lazy" alt=""><p>${w.c ? `<bdi>${esc(w.c)}</bdi>` : '<span class="soft">בלי שם</span>'}</p></button>${w.v ? '<span class="tag">סרטון</span>' : ""}<button class="grip" type="button" aria-label="שינוי המיקום של ${what} ${n + 1}. מקשי החצים"></button><div class="two-btn"><button type="button" data-edit="${w.id}">עריכה</button><button type="button" data-cut="${w.id}" aria-label="הסרת ${what} ${n + 1}">הסרה</button></div></li>`; }).join(""); m.dispatchEvent(new Event("input", { bubbles: true })); };
  const put = w => { const l = get(); set([...l, { ...w, id: l.reduce((k, x) => Math.max(k, x.id), -1) + 1 }]); paint(); }, cut = id => { set(get().filter(w => w.id !== id)); paint(); };
  dropZone(zone, $("input", zone), async files => { let n = 0; zone.classList.add("busy"); for (const f of files) { label.textContent = `מעלה תמונה ${++n} מתוך ${files.length}`; try { const u = await upload(f, false); if (u) put({ i: u.ref, w: u.w, h: u.h }); } catch (e) { oops(e); } } label.textContent = idle; zone.classList.remove("busy"); });
  const add = () => { const id = tube(inp.value); if (!id) return toast("זה לא קישור לסרטון ביוטיוב.", { bad: true }); put({ v: inp.value.trim() }); inp.value = ""; box.lastElementChild.scrollIntoView({ block: "center" }); };
  $("#add-clip", m).onclick = add; inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); add(); } };
  box.onclick = e => { const c = e.target.closest("[data-cut]"), o = e.target.closest("[data-edit]"); if (c) cut(+c.dataset.cut); else if (o) editWork(get().find(w => w.id === +o.dataset.edit), w => { set(get().map(x => (x.id === w.id ? w : x))); paint(); }, () => cut(+o.dataset.edit)); };
  sortable(box, ids => { set(ids.map(i => get().find(w => w.id === i))); m.dispatchEvent(new Event("input", { bubbles: true })); }); paint();
}
/** One picture or clip: its name, another file in its place, or out. */
function editWork(w, done, cut) {
  let now = { ...w }; const mine = /^f:/.test(w.v || ""), what = w.v ? "סרטון" : "תמונה";
  const d = node(`<dialog class="box-dialog work" aria-label="עריכת ${what}"><form novalidate><h2>עריכת ${what}</h2><div class="look"></div>
    ${w.v ? "" : '<label class="btn swap"><input type="file" accept="image/*"><span>החלפה בתמונה אחרת</span></label>'}${w.v && !mine ? url("v", "קישור לסרטון ביוטיוב", w.v) : ""}
    <label class="f"><span>שם או תיאור קצר</span><input name="c" dir="auto" maxlength="200" value="${esc(w.c || "")}"><small>לא חובה. מופיע באתר מתחת ל${what} כשפותחים בגדול.</small></label>
    <div class="go"><button class="btn main">אישור</button><button class="btn" type="button" data-x>ביטול</button><button class="btn quiet bad" type="button" data-out>הסרה</button></div></form></dialog>`), look = $(".look", d), f = $("form", d);
  const paint = () => { look.innerHTML = mine ? `<video src="${BASE}/assets/video/${esc(now.v.slice(2))}.mp4" poster="${esc(still(now, "l"))}" controls playsinline preload="none"></video>` : `<img src="${esc(still(now, "l"))}" alt="">`; }; paint();
  const swap = $(".swap", d); if (swap) dropZone(swap, $("input", swap), async ([file]) => { const t = $("span", swap), old = t.textContent; t.textContent = "מעלה…"; try { const u = await upload(file, false); if (u) { now = { ...now, i: u.ref, w: u.w, h: u.h }; paint(); } } catch (e) { oops(e); } t.textContent = old; });
  $("[data-x]", d).onclick = () => d.close(); $("[data-out]", d).onclick = () => { d.close(); cut(); }; d.onclose = () => d.remove();
  f.onsubmit = e => { e.preventDefault(); const c = val(f, "c").trim(); if (f.elements.v) { if (!tube(val(f, "v"))) return toast("זה לא קישור לסרטון ביוטיוב.", { bad: true }); now.v = val(f, "v").trim(); } delete now.c; if (c) now.c = c; d.close(); done(now); };
  document.body.append(d); d.showModal();
}
function artistPage(m, a) {
  const x = a || { visible: 1, grp: "musicians", links: {}, works: [] }, mine = a ? creditedTo(a.name) : []; let works = x.works.map((w, id) => ({ ...w, id }));
  m.innerHTML = `<a class="back" href="#/artists">כל האמנים</a>
    <div class="top who">${thumb(x.photo, true)}<h1><bdi>${a ? esc(a.name) : "אמן חדש"}</bdi></h1>${a && !a.visible ? '<span class="tag dim">מוסתר</span>' : ""}${a && a.visible ? `<a class="btn" href="${BASE}/artists/${a.slug}" target="_blank">לצפייה באתר</a>` : ""}</div>
    <form class="artist" novalidate><div class="wide">
      <section><h2>פרטים</h2><div class="pair"><label class="f"><span>שם</span><input name="name" dir="auto" maxlength="80" value="${esc(x.name)}"></label><label class="f"><span>תחום (לא חובה)</span><input name="role" maxlength="80" dir="auto" value="${esc(x.role || "")}"><small>למשל Painter או VJ artist.</small></label></div>
        <div role="radiogroup" aria-label="סוג"><span class="f"><span>סוג</span></span><div class="seg">${Object.entries(ONE).map(([k, t]) => `<label><input type="radio" name="grp" value="${k}"${x.grp === k ? " checked" : ""}><span>${t}</span></label>`).join("")}</div></div>
        <label class="f"><span>ביוגרפיה</span><textarea name="bio" rows="12" dir="auto" maxlength="3000">${esc(x.bio)}</textarea><small>האתר באנגלית, אז כדאי לכתוב כאן באנגלית. שורה ריקה פותחת פסקה חדשה.</small></label></section>
      <section class="works"><div class="sec"><h2>גלריה וסרטונים</h2><span class="soft" id="works-n"></span></div><p class="soft">גוררים כדי לשנות סדר. לחיצה על תמונה פותחת אותה לעריכה, להחלפה או להסרה.</p>
        <div class="adders"><label class="drop"><input type="file" accept="image/*" multiple><b>הוספת תמונות</b><span class="soft">אפשר לבחור כמה ביחד, או לגרור לכאן</span></label><div class="paste"><label class="f"><span>הוספת סרטון מיוטיוב</span><input id="clip" dir="ltr" inputmode="url" autocomplete="off" placeholder="https://"></label><div><button class="btn" type="button" id="add-clip">הוספת הסרטון</button></div></div></div><ul class="grid mini"></ul></section></div>
      <div class="narrow"><section><h2>תמונה ראשית</h2>${picture("", x.photo)}<p class="soft">לחיצה על התמונה מחליפה אותה.</p>${check("visible", "מוצג באתר", x.visible)}</section>
        <section><h2>קישורים</h2>${Object.entries(LINK).map(([k, t]) => url(k, t, x.links[k])).join("")}</section>
        ${a ? `<section><h2>ריליסים באתר</h2>${mine.length ? `<ul class="mine">${mine.slice(0, 5).map(r => `<li>${thumb(r.cover)}<span dir="auto">${esc(r.title)}</span></li>`).join("")}</ul><button class="btn" type="button" id="mine">${mine.length === 1 ? "לעריכת הריליס" : `לכל ${mine.length} הריליסים`}</button>` : '<p class="soft">אין כרגע. ריליס מתחבר לכאן לבד כששם האמן בו זהה לשם שלמעלה.</p>'}</section>` : ""}</div>
      <p class="err" role="alert" hidden></p><div class="savebar"><button class="btn main">${a ? "שמירת השינויים" : "הוספה לאתר"}</button><span class="soft" id="state" role="status"></span>${a ? '<button class="btn quiet bad" type="button" data-del>מחיקת האמן</button>' : ""}</div></form>`;
  const f = $("form.artist", m), err = $(".err", f), state = $("#state", m);
  const read = () => ({ name: val(f, "name"), grp: val(f, "grp"), role: val(f, "role"), bio: val(f, "bio"), photo: val(f, "image"), links: Object.fromEntries(Object.keys(LINK).map(k => [k, val(f, k)])), works: works.map(({ id, ...w }) => w), visible: on(f, "visible") }), snap = () => JSON.stringify(read());
  wirePicture(f); wireWorks(f, () => works, l => { works = l; }); const first = snap(), mark = () => { state.textContent = snap() !== first ? "יש שינויים שלא נשמרו" : a ? "הכול שמור" : ""; }; mark();
  f.addEventListener("input", mark); f.addEventListener("change", mark); guard = () => m.isConnected && snap() !== first;
  f.onsubmit = e => { e.preventDefault(); err.hidden = true; busy($(".savebar .main", f), "שומר…", async () => { try { const r = await call(a ? "PUT" : "POST", a ? `artists/${a.id}` : "artists", read()); guard = null; if (!a) history.replaceState(null, "", `#/artists/${r.id}`); await refresh(); toast(a ? "נשמר ומופיע באתר" : "האמן נוסף. אפשר להמשיך לערוך כאן."); } catch (z) { if (z.status === 401) return oops(z); err.textContent = z.message; err.hidden = false; err.scrollIntoView({ block: "center" }); if (!(z instanceof ApiError)) console.error(z); } }); };
  if ($("#mine", m)) $("#mine", m).onclick = () => { nextFind = a.name; location.hash = "#/releases"; };
  if (a) $("[data-del]", f).onclick = async () => { try { guard = null; history.replaceState(null, "", "#/artists"); await remove("artists", a, a.name); } catch (z) { oops(z); } };
}
function editShot(g) {
  editor({ title: "עריכת תמונה", item: g, type: "gallery", name: "התמונה", body: `<img src="${pic(g.image, "l")}" alt="" style="border-radius:10px;max-height:46vh"><label class="f"><span>כיתוב</span><input name="caption" dir="auto" maxlength="200" value="${esc(g.caption)}"><small>לא חובה. מופיע מתחת לתמונה.</small></label>${check("visible", "מוצג באתר", g.visible)}`,
    read: f => ({ image: g.image, w: g.w, h: g.h, caption: val(f, "caption"), visible: on(f, "visible") }) });
}
start();
