// The listening room: songs that were sent to the label, a player with notes on the exact second, and the answer to the artist.
import { $, $$, ApiError, BASE, ask, call, dropZone, esc, node, toast } from "./lib.js";

const STATE = { new: "מחכה להחלטה", yes: "מתאים ללייבל", changes: "צריך תיקונים", no: "לא מתאים" }, VERDICT = { yes: "מתאים", maybe: "אולי", no: "לא" };
const clock = s => (s >= 0 && isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");
const some = (n, one, two, many) => (n === 1 ? `לפני ${one}` : n === 2 ? `לפני ${two}` : `לפני ${n} ${many}`), ago = t => { const m = Math.round((Date.now() - t) / 6e4), h = Math.round(m / 60), d = Math.round(h / 24); return m < 1 ? "עכשיו" : m < 60 ? some(m, "דקה", "שתי דקות", "דקות") : h < 24 ? some(h, "שעה", "שעתיים", "שעות") : d === 1 ? "אתמול" : d < 31 ? some(d, "יום", "יומיים", "ימים") : new Date(t).toLocaleDateString("he-IL", { day: "numeric", month: "long", year: "numeric" }); };
const HOSTS = { drive: "גוגל דרייב", dropbox: "דרופבוקס", soundcloud: "סאונדקלאוד" }, hostOf = u => (/google\.com/.test(u) ? "drive" : /dropbox\.com/.test(u) ? "dropbox" : /soundcloud\.com/.test(u) ? "soundcloud" : "");
const initial = n => (String(n || "?").trim()[0] || "?").toUpperCase();

export const songs = S => (S.tracks || []).filter(t => !t.deleted_at);
const said = (S, t) => S.reviews.filter(r => r.track_id === t.id), opinions = (S, t) => said(S, t).filter(r => r.verdict && r.v === Math.max(0, t.files.length - 1));
/** Songs still open, on which this person has not said anything about the latest version. */
export const waiting = S => songs(S).filter(t => t.state === "new" && !opinions(S, t).some(r => r.user_id === S.user.id));

/* ---------- The player. One for the whole panel, so a redraw never stops the music ---------- */
const audio = new Audio(); audio.preload = "metadata"; let loaded = "", blob = "", paint = () => {};
["timeupdate", "play", "pause", "ended", "loadedmetadata", "waiting", "playing", "seeked"].forEach(e => audio.addEventListener(e, () => paint(e)));
export const hush = () => { audio.pause(); paint = () => {}; };
const srcOf = (t, v) => `${BASE}/api/admin/studio/audio/${t.id}/${v}`;
async function load(t, v) {
  const key = `${t.id}/${v}/${t.files[v].t}`; if (loaded === key) return; loaded = key; audio.pause(); if (blob) { URL.revokeObjectURL(blob); blob = ""; }
  if (!t.files[v].a) { audio.src = srcOf(t, v); return; }
  const d = await (await fetch(srcOf(t, v))).json(); if (loaded !== key) return; const bytes = Uint8Array.from(atob(String(d.data || "").replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)); blob = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" })); audio.src = blob;
}
/** The shape of the sound, worked out once in the first browser that opens the song and then kept. */
const BARS = 240;
async function shape(t, v) {
  const r = await fetch(t.files[v].a ? blob : srcOf(t, v)); if (!r.ok || +r.headers.get("content-length") > 12e7) return null; const c = new OfflineAudioContext(1, 8000, 8000), b = await c.decodeAudioData(await r.arrayBuffer()), d = b.getChannelData(0), n = Math.floor(d.length / BARS), out = []; let top = 0;
  for (let i = 0; i < BARS; i++) { let s = 0; for (let j = i * n; j < (i + 1) * n; j += 3) s += d[j] * d[j]; const x = Math.sqrt(s / (n / 3)); out.push(x); top = Math.max(top, x); }
  const p = out.map(x => Math.max(1, Math.round((x / (top || 1)) ** .8 * 35)).toString(36)).join(""); await call("PUT", `studio/tracks/${t.id}/peaks`, { v, p, s: b.duration }).catch(() => {}); return { p, s: b.duration };
}
const bars = p => [...p].map(c => parseInt(c, 36) / 35);
function wave(cv, p, at = 0, hover = -1) {
  const w = cv.clientWidth, h = cv.clientHeight, k = devicePixelRatio || 1; if (!w) return; if (cv.width !== Math.round(w * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); } const x = cv.getContext("2d"); x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h);
  const step = w < 260 ? 3 : 5, n = Math.floor(w / step), l = p ? bars(p) : null; for (let i = 0; i < n; i++) { const f = i / n; let a = .07; if (l) { a = 0; const from = Math.floor(f * l.length), to = Math.max(from + 1, Math.floor((i + 1) / n * l.length)); for (let j = from; j < to; j++) a = Math.max(a, l[j]); } const H = Math.max(2, a * (h - 4)); x.fillStyle = f < at ? "#ff5a3c" : hover >= 0 && f < hover ? "rgba(236,229,221,.62)" : "rgba(236,229,221,.30)"; x.beginPath(); x.roundRect(i * step, (h - H) / 2, step - (step > 3 ? 2 : 1), H, 1.5); x.fill(); }
}

/* ---------- Letters ---------- */
const LETTER = {
  en: { hi: n => `Hi${n ? ` ${n}` : ""},`, sub: t => `Your track "${t}"`, sign: "Comet Collective",
    yes: (t, notes) => `Thank you for sending us "${t}". We listened to it together, and we would love to talk about releasing it on Comet Collective.${notes ? `\n\nA few notes from our side:\n${notes}` : ""}\n\nIs the track still free for release? Reply here and we will take it from there.`,
    changes: (t, notes) => `Thank you for sending us "${t}". We like where it is going.${notes ? ` These are our notes:\n${notes}` : " It is not quite there yet."}\n\nIf you work on it, send us the new version in a reply to this email.`,
    no: (t, notes) => `Thank you for sending us "${t}". We listened to it, and it is not the right fit for the label at the moment.${notes ? `\n\nA few notes that may help:\n${notes}` : ""}\n\nWe wish you the best with it.` },
  he: { hi: n => `היי${n ? ` ${n}` : ""},`, sub: t => `השיר „${t}”`, sign: "Comet Collective",
    yes: (t, notes) => `תודה ששלחת לנו את „${t}”. הקשבנו לו יחד, ונשמח לדבר על שחרור שלו ב־Comet Collective.${notes ? `\n\nכמה הערות מהצד שלנו:\n${notes}` : ""}\n\nהשיר עדיין פנוי לשחרור? אפשר לענות כאן, ונמשיך משם.`,
    changes: (t, notes) => `תודה ששלחת לנו את „${t}”. אהבנו את הכיוון.${notes ? ` אלה ההערות שלנו:\n${notes}` : " הוא עוד לא לגמרי שם."}\n\nאם עובדים עליו, אפשר לשלוח לנו את הגרסה החדשה בתשובה למייל הזה.`,
    no: (t, notes) => `תודה ששלחת לנו את „${t}”. הקשבנו לו, והוא לא מתאים ללייבל כרגע.${notes ? `\n\nכמה הערות שאולי יעזרו:\n${notes}` : ""}\n\nבהצלחה איתו.` } };
export const bubbles = (first, mails) => [...(first && first.body ? [{ out: 0, who: first.name, body: first.body, created_at: first.created_at, files: [] }] : []), ...mails.filter(m => !(first && !m.out && m.body === first.body))].map(m => `<li class="bub${m.out ? " out" : ""}"><p dir="auto">${esc(m.body)}</p>${(m.files || []).map(f => `<span class="tag dim"><bdi>${esc(f)}</bdi></span>`).join("")}<small><bdi>${esc(m.who)}</bdi>, ${ago(m.created_at)}</small></li>`).join("");
export const mailto = (to, subject, body) => { const a = document.createElement("a"); a.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`; a.click(); };

/* ---------- Files on their way in ---------- */
const PIECE = 8388608, raw = (method, path, body, headers, tick) => new Promise((yes, no) => { const x = new XMLHttpRequest(); x.open(method, `${BASE}/api/admin/studio/${path}`); x.setRequestHeader("x-comet", "1"); for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v); if (tick) x.upload.onprogress = e => tick(e.loaded); x.onload = () => { let d = null; try { d = JSON.parse(x.responseText); } catch {} x.status < 300 && d ? yes(d) : no(new ApiError(d && d.error || "ההעלאה נעצרה. נסו שוב.", x.status)); }; x.onerror = () => no(new ApiError("אין חיבור לשרת. בדקו את האינטרנט ונסו שוב.", 0)); x.send(body); });
async function send(id, file, tick) {
  const name = encodeURIComponent(file.name), s = await call("POST", `studio/tracks/${id}/upload`, { name: file.name, size: file.size, type: file.type });
  if (s.small) return raw("POST", `tracks/${id}/file`, file, { "content-type": file.type || "application/octet-stream", "x-name": name }, n => tick(n / file.size));
  let r; for (let at = 0; at < file.size; at += PIECE) { const to = Math.min(file.size, at + PIECE); r = await raw("PUT", `tracks/${id}/upload`, file.slice(at, to), { "x-key": s.key, "x-name": name, "content-range": `bytes ${at}-${to - 1}/${file.size}` }, n => tick((at + n) / file.size)); } return r;
}
const SOUND = /\.(mp3|wav|aiff?|flac|m4a|ogg)$/i;
/** New song, a corrected version, or changing the details: one small window for the three. */
function songBox(C, t, version) {
  const isNew = !t, d = node(`<dialog class="box-dialog work" aria-label="${isNew ? "שיר חדש" : version ? "גרסה חדשה" : "פרטי השיר"}"><form novalidate><h2>${isNew ? "שיר חדש" : version ? `גרסה חדשה של <bdi>${esc(t.title)}</bdi>` : "פרטי השיר"}</h2>
    ${isNew || version ? `<label class="f"><span>קישור לשיר</span><input name="url" dir="ltr" inputmode="url" autocomplete="off" placeholder="https://drive.google.com/"><small>מגוגל דרייב, מדרופבוקס או מסאונדקלאוד, פתוח לכל מי שיש לו את הקישור.</small></label><label class="drop"><input type="file" accept="audio/*,.mp3,.wav,.aif,.aiff,.flac,.m4a"><b>או העלאת קובץ שמע</b><span class="soft">בלחיצה, או בגרירה לכאן</span></label>` : ""}
    ${version ? "" : `<div class="pair"><label class="f"><span>שם השיר</span><input name="title" dir="auto" maxlength="200" value="${esc(t ? t.title : "")}"></label><label class="f"><span>אמן</span><input name="artist" dir="auto" maxlength="200" value="${esc(t ? t.artist : "")}"></label></div><label class="f"><span>המייל של האמן</span><input name="email" type="email" dir="ltr" maxlength="200" value="${esc(t ? t.email : "")}"><small>לא חובה. לכתובת הזאת תישלח התשובה.</small></label>`}
    <p class="err" role="alert" hidden></p><div class="go"><button class="btn main">${isNew ? "הוספה לחדר" : "שמירה"}</button><button class="btn" type="button" data-x>ביטול</button>${t && !version && C.boss ? '<button class="btn quiet bad" type="button" data-del>מחיקה</button>' : ""}</div></form></dialog>`);
  const f = $("form", d), err = $(".err", d), zone = $(".drop", d), go = $(".go .main", d); let file = null, made = 0;
  if (zone) dropZone(zone, $("input", zone), ([x]) => { if (!SOUND.test(x.name) && !/^audio\//.test(x.type)) return toast("אפשר להעלות קובצי שמע בלבד.", { bad: true }); file = x; $("b", zone).textContent = x.name; $(".soft", zone).textContent = `${(x.size / 1048576).toFixed(1)} מגה`; if (f.elements.title && !f.elements.title.value) f.elements.title.value = x.name.replace(SOUND, "").replace(/[_]+/g, " "); });
  $("[data-x]", d).onclick = () => d.close(); d.onclose = () => d.remove(); if ($("[data-del]", d)) $("[data-del]", d).onclick = async () => { d.close(); try { await call("DELETE", `studio/tracks/${t.id}`); hush(); location.hash = "#/studio"; await C.refresh(); toast("השיר הועבר לסל המחזור", { action: "ביטול", run: async () => { await call("POST", `studio/tracks/${t.id}/restore`, {}); await C.refresh(); } }); } catch (e) { C.oops(e); } };
  f.onsubmit = async e => { e.preventDefault(); err.hidden = true; const v = Object.fromEntries(new FormData(f)), url = String(v.url || "").trim(); go.disabled = true;
    try {
      if ((isNew || version) && !file && !url) throw new ApiError("צריך להדביק קישור או לבחור קובץ.", 0); let id = t ? t.id : made;
      if (isNew && !id) id = made = (await call("POST", "studio/tracks", { title: v.title, artist: v.artist, email: v.email, url: file ? "" : url })).id; else if (!version && !isNew) await call("PUT", `studio/tracks/${id}`, { title: v.title, artist: v.artist, email: v.email }); else if (version && !file) await call("POST", `studio/tracks/${id}/link`, { url });
      if (file) await send(id, file, x => { go.textContent = `מעלה ${Math.round(x * 100)}%`; }); d.close(); if (isNew) { await C.pull(); location.hash = `#/studio/${id}`; } else await C.refresh(); toast(isNew ? "השיר בחדר ההאזנה" : version ? "הגרסה החדשה בחדר ההאזנה" : "נשמר");
    } catch (x) { if (x.status === 401) return C.oops(x); err.textContent = x.message; err.hidden = false; if (!(x instanceof ApiError)) console.error(x); } finally { go.disabled = false; if (/מעלה/.test(go.textContent)) go.textContent = isNew ? "הוספה לחדר" : "שמירה"; } };
  document.body.append(d); d.showModal(); if (f.elements.url) f.elements.url.focus();
}

/* ---------- The list ---------- */
let filter = "mine", find = "";
const faces = (S, t) => { const l = opinions(S, t); return l.length ? `<span class="faces">${l.map(r => `<i class="${r.verdict}" title="${esc(r.who)}: ${VERDICT[r.verdict]}">${esc(initial(r.who))}<span class="vh">${esc(r.who)}: ${VERDICT[r.verdict]}</span></i>`).join("")}</span>` : ""; };
function list(m, C) {
  const S = C.S(), all = songs(S), GROUPS = { mine: ["מחכים לך", waiting(S)], open: ["פתוחים", all.filter(t => t.state === "new")], yes: ["מתאימים", all.filter(t => t.state === "yes")], changes: ["בתיקונים", all.filter(t => t.state === "changes")], no: ["לא מתאימים", all.filter(t => t.state === "no")] };
  if (filter === "mine" && !GROUPS.mine[1].length && GROUPS.open[1].length) filter = "open";
  m.innerHTML = `<div class="top"><h1>חדר האזנה</h1>${S.google.state === "ok" ? '<button class="btn" id="check">בדיקת מייל</button>' : ""}<button class="btn main" id="new">שיר חדש</button></div>
    ${S.google.state === "ok" || !C.boss ? "" : `<p class="hintbar">${S.google.state === "error" ? "החיבור לחשבון הגוגל נעצר, ושירים במייל לא נכנסים." : "אחרי חיבור חשבון הגוגל של הלייבל, שירים שנשלחים במייל ייכנסו לכאן לבד והתשובות יֵצאו מכאן."} <a href="#/connections">למסך החיבורים</a></p>`}
    ${all.length ? `<div class="tools"><div class="seg" role="radiogroup" aria-label="איזה שירים להציג">${Object.entries(GROUPS).map(([k, [n, l]]) => `<label><input type="radio" name="g" value="${k}"${k === filter ? " checked" : ""}><span>${n}<b>${l.length}</b></span></label>`).join("")}</div><input type="search" placeholder="חיפוש שיר או אמן" aria-label="חיפוש שיר או אמן" value="${esc(find)}"></div><ul class="rows songs"></ul><p class="soft" id="none" hidden></p>` : '<div class="empty"><h2>אין עדיין שירים</h2><p class="soft">כל שיר שנשלח מהטופס בעמוד Contact נכנס לכאן. אפשר גם להוסיף שיר בעצמכם.</p></div>'}`;
  $("#new", m).onclick = () => songBox(C); if ($("#check", m)) $("#check", m).onclick = e => C.busy(e.target, "בודק…", () => C.mail(true));
  const box = $(".songs", m); if (!box) return; const fill = () => {
    const q = find.toLowerCase().trim(), l = (q ? all : GROUPS[filter][1]).filter(t => `${t.title} ${t.artist} ${t.email}`.toLowerCase().includes(q)); const none = $("#none", m); none.hidden = l.length > 0; none.textContent = q ? "לא נמצא שיר כזה." : filter === "mine" ? "שמעת הכול. אין שירים שמחכים לך." : "אין כאן שירים כרגע.";
    box.innerHTML = l.map(t => { const f = t.files.at(-1) || {}, mine = said(S, t).some(r => r.user_id === S.user.id); return `<li class="row"><a class="open" href="#/studio/${t.id}"><canvas class="mini-wave" data-p="${f.p || ""}" aria-hidden="true"></canvas><span class="txt"><b dir="auto">${esc(t.title)}</b><span><bdi>${esc(t.artist || t.email || "")}</bdi></span></span>${faces(S, t)}<span class="meta"><span>${ago(f.t || t.created_at)}</span><span>${t.files.length > 1 ? `גרסה ${t.files.length}` : t.source === "team" ? `<bdi>${esc(t.who)}</bdi>` : t.source === "mail" ? "הגיע במייל" : "מהטופס באתר"}</span></span>${t.state !== "new" ? `<span class="tag ${t.state}">${STATE[t.state]}</span>` : mine ? "" : '<span class="tag">חדש</span>'}</a></li>`; }).join("");
    $$("canvas", box).forEach(c => wave(c, c.dataset.p));
  }; fill(); $(".tools input[type=search]", m).oninput = e => { find = e.target.value; fill(); }; $$("[name=g]", m).forEach(r => r.onchange = () => { filter = r.value; find = ""; $(".tools input[type=search]", m).value = ""; fill(); });
}

/* ---------- One song ---------- */
const ICON = { play: '<path d="M8 5.2v13.6L19 12z"/>', pause: '<path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z"/>', back: '<path d="M12 5V1.8L7.2 6 12 10.200V7a5.500 5.500 0 1 1-5.500 5.500h-2A7.500 7.500 0 1 0 12 5z"/>', fwd: '<path d="M12 5V1.800L16.800 6 12 10.200V7a5.500 5.500 0 1 0 5.500 5.500h2A7.500 7.500 0 1 1 12 5z"/>' }, svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
let draft = { id: 0 };
function page(m, C, t, v) {
  let S = C.S(); const last = t.files.length - 1; v = v >= 0 && v <= last ? v : last; const f = t.files[v]; if (draft.id !== t.id) draft = { id: t.id, state: "", lang: /[א-ת]/.test(t.title + t.artist + ((S.messages.find(x => x.id === t.message_id) || {}).body || "")) ? "he" : "en", text: null, note: "", at: -1 };
  m.innerHTML = `<a class="back" href="#/studio">כל השירים</a>
    <div class="top song"><div><h1><bdi>${esc(t.title)}</bdi></h1><p class="soft"><bdi>${esc(t.artist || "אמן לא ידוע")}</bdi>${t.source === "team" ? `. הוסיפו: <bdi>${esc(t.who)}</bdi>` : `. ${t.source === "mail" ? "הגיע במייל" : "נשלח מהטופס באתר"} ${ago(t.created_at)}`}</p></div><span class="tag ${t.state}" id="st">${STATE[t.state]}</span><button class="btn" id="edit">פרטים</button>${C.boss ? `<button class="btn" id="rel"${t.state === "yes" ? "" : " hidden"}>הפיכה לריליס</button>` : ""}</div>
    <section class="deck" dir="ltr">${f ? `<div class="wavebox"><canvas tabindex="0" role="slider" aria-label="מקום בשיר" aria-valuemin="0"></canvas><div class="pins"></div></div><div class="keys"><button type="button" class="big" id="play" aria-label="ניגון">${svg("play")}</button><button type="button" id="b10" aria-label="עשר שניות אחורה">${svg("back")}</button><button type="button" id="f10" aria-label="עשר שניות קדימה">${svg("fwd")}</button><output class="time"><b>0:00</b> / <span>${f.s ? clock(f.s) : "0:00"}</span></output><span class="gap"></span>${t.files.length > 1 ? `<select id="ver" dir="rtl" aria-label="גרסה">${t.files.map((x, i) => `<option value="${i}"${i === v ? " selected" : ""}>גרסה ${i + 1}${i === last ? ", האחרונה" : ""}</option>`).join("")}</select>` : ""}${f.u ? `<a class="btn quiet" dir="rtl" href="${esc(f.u)}" target="_blank" rel="noopener noreferrer">פתיחה ב${HOSTS[hostOf(f.u)] || "מקור"}</a>` : ""}<button type="button" class="btn quiet" dir="rtl" id="newv">גרסה חדשה</button></div>` : `<div class="keys" dir="rtl"><span class="soft">אין עדיין קובץ לשיר הזה.</span><span class="gap"></span><button type="button" class="btn main" id="newv">הוספת קובץ</button></div>`}</section>
    <div class="room"><section class="notes"><div class="sec"><h2>מה דעתך?</h2><span class="soft" id="who"></span></div><div class="seg verdicts" role="radiogroup" aria-label="מה דעתך על השיר">${Object.entries(VERDICT).map(([k, n]) => `<label class="${k}"><input type="radio" name="vd" value="${k}"><span>${n}</span></label>`).join("")}</div>
      <form class="note"><textarea name="body" rows="3" dir="auto" maxlength="2000" placeholder="מה שמעת? כשמתחילים לכתוב, ההערה נצמדת לשנייה שמתנגנת." aria-label="הערה חדשה">${esc(draft.note)}</textarea><div class="under"><button type="button" class="chip" id="pin" aria-pressed="false" dir="ltr"></button><label class="check"><input type="checkbox" name="share" checked>לצרף לתשובה לאמן</label><button class="btn main">הוספת הערה</button></div></form><ul class="said"></ul></section>
      <section class="answer"></section></div>`;
  const cv = $(".wavebox canvas", m), time = $(".time b", m), len = $(".time span", m), pins = $(".pins", m), play = $("#play", m), key = f && `${t.id}/${v}/${f.t}`; let hover = -1;
  const total = () => (loaded === key && isFinite(audio.duration) && audio.duration) || (f && f.s) || 0, now = () => (loaded === key ? audio.currentTime : 0), seek = s => { if (loaded === key) { audio.currentTime = Math.max(0, Math.min(total() - .05, s)); paint(); } };
  $("#edit", m).onclick = () => songBox(C, t); $("#newv", m).onclick = () => songBox(C, t, true); if ($("#rel", m)) $("#rel", m).onclick = () => { audio.pause(); C.release({ title: t.title, artist: t.artist, visible: 0, current: 0 }); }; if ($("#ver", m)) $("#ver", m).onchange = e => page(m, C, t, +e.target.value);

  /* player */
  if (f) {
    const link = f.u && !(hostOf(f.u) === "drive" ? /\/file\/d\/|[?&]id=/.test(f.u) : hostOf(f.u) === "dropbox" ? !/\/(sh|scl\/fo)\//.test(f.u) : false);
    const stuck = async () => { // the sound itself is out of reach, so the page of the service is shown in its place
      if (!m.isConnected) return; let why = "אי אפשר לנגן את הקישור הזה כאן."; try { const r = await fetch(srcOf(t, v)); if (!r.ok) why = (await r.json()).error || why; } catch {} const id = (/\/file\/d\/([\w-]+)|[?&]id=([\w-]+)/.exec(f.u || "") || []).slice(1).find(Boolean), frame = hostOf(f.u || "") === "soundcloud" ? `https://w.soundcloud.com/player/?url=${encodeURIComponent(f.u)}&color=%23c4201f` : id ? `https://drive.google.com/file/d/${id}/preview` : ""; const box = $(".wavebox", m); if (box) box.outerHTML = `<div class="stuck" dir="rtl"><p>${esc(hostOf(f.u || "") === "soundcloud" ? "שיר מסאונדקלאוד מתנגן בנגן שלהם, ולכן אין כאן הצמדה של הערות לשנייה." : why)}</p>${frame ? `<iframe src="${esc(frame)}" allow="autoplay" title="נגן"></iframe>` : ""}</div>`; $$("#play,#b10,#f10,.time", m).forEach(x => x.remove());
    };
    if (link) stuck(); else {
      audio.onerror = () => { if (loaded === key) { loaded = ""; stuck(); } }; load(t, v).then(async () => { if (f.p) return; cv.classList.add("think"); try { const x = await shape(t, v); if (x) { f.p = x.p; f.s = Math.round(x.s); } } catch {} cv.classList.remove("think"); paint(); }).catch(stuck);
      play.onclick = () => (audio.paused ? audio.play().catch(() => {}) : audio.pause()); $("#b10", m).onclick = () => seek(now() - 10); $("#f10", m).onclick = () => seek(now() + 10);
      const spot = e => { const r = cv.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); }; let drag = false;
      cv.onpointerdown = e => { drag = true; cv.setPointerCapture(e.pointerId); seek(spot(e) * total()); }; cv.onpointermove = e => { hover = spot(e); drag ? seek(hover * total()) : paint(); }; cv.onpointerup = () => { drag = false; }; cv.onpointerleave = () => { hover = -1; paint(); };
      cv.onkeydown = e => { const s = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key]; if (s) { e.preventDefault(); seek(now() + s); } };
      m.onkeydown = e => { if (e.key === " " && !/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(e.target.tagName)) { e.preventDefault(); play.click(); } };
    }
  }
  let shown = null; paint = e => {
    if (!m.isConnected || !cv || !cv.isConnected) return; const T = total(), n = now(); wave(cv, f.p, T ? n / T : 0, hover); time.textContent = clock(n); if (T) len.textContent = clock(T); cv.setAttribute("aria-valuemax", Math.round(T)); cv.setAttribute("aria-valuenow", Math.round(n)); cv.setAttribute("aria-valuetext", clock(n));
    const on = loaded === key && !audio.paused; if (on !== shown) { shown = on; play.innerHTML = svg(on ? "pause" : "play"); play.setAttribute("aria-label", on ? "עצירה" : "ניגון"); } if (draft.at < 0) chip();
    $$(".said li[data-at]", m).forEach(li => li.classList.toggle("on", on && Math.abs(n - li.dataset.at) < 2.5));
  }; new ResizeObserver(() => paint()).observe(m);

  /* notes */
  const area = $(".note textarea", m), pin = $("#pin", m), chip = () => { const s = draft.at >= 0 ? draft.at : now(); pin.textContent = draft.at === -2 ? "בלי זמן" : clock(s); pin.setAttribute("aria-pressed", String(draft.at !== -2)); pin.setAttribute("aria-label", draft.at === -2 ? "ההערה כללית. לחיצה מצמידה אותה לשנייה" : `ההערה צמודה ל־${clock(s)}. לחיצה הופכת אותה לכללית`); pin.hidden = !f || !cv || !cv.isConnected; };
  pin.onclick = () => { draft.at = draft.at === -2 ? Math.floor(now()) : -2; chip(); }; area.oninput = () => { draft.note = area.value; if (area.value && draft.at === -1) draft.at = now() > 0 ? Math.floor(now()) : -2; if (!area.value) draft.at = -1; chip(); };
  const again = async () => { await C.pull(); S = C.S(); t = songs(S).find(x => x.id === t.id) || t; draw(); };
  $(".note", m).onsubmit = async e => { e.preventDefault(); const b = $(".note .main", m); if (!area.value.trim()) return area.focus(); await C.busy(b, "שומר…", async () => { try { await call("POST", `studio/tracks/${t.id}/review`, { body: area.value, at: draft.at >= 0 ? draft.at : -1, v, share: $("[name=share]", m).checked }); area.value = draft.note = ""; draft.at = -1; await again(); } catch (x) { C.oops(x); } }); };
  $$("[name=vd]", m).forEach(r => r.onchange = async () => { try { await call("POST", `studio/tracks/${t.id}/review`, { verdict: r.value, v }); await again(); } catch (x) { C.oops(x); } });
  function draw() {
    const l = said(S, t), here = l.filter(r => r.verdict && r.v === v), my = here.find(r => r.user_id === S.user.id); $$("[name=vd]", m).forEach(r => { r.checked = !!my && my.verdict === r.value; }); $("#who", m).innerHTML = here.length ? here.map(r => `<span class="op ${r.verdict}"><bdi>${esc(r.who)}</bdi>: ${VERDICT[r.verdict]}</span>`).join("") : "עוד אף אחד לא נתן דעה";
    const notes = l.filter(r => r.body).sort((a, b) => b.v - a.v || (a.at < 0) - (b.at < 0) || a.at - b.at || a.created_at - b.created_at);
    $(".said", m).innerHTML = notes.map(r => `<li data-id="${r.id}"${r.at >= 0 && r.v === v ? ` data-at="${r.at}"` : ""}>${r.at >= 0 ? `<button type="button" class="chip" dir="ltr" data-go="${r.v === v ? r.at : -1}" aria-label="מעבר ל־${clock(r.at)}">${clock(r.at)}</button>` : '<span class="chip none">כללי</span>'}<div><p dir="auto">${esc(r.body)}</p><small><bdi>${esc(r.who)}</bdi>, ${ago(r.created_at)}${r.v !== v ? `, על גרסה ${r.v + 1}` : ""}</small></div><button type="button" class="share" aria-pressed="${!!r.share}" data-share title="${r.share ? "ההערה תצורף לתשובה לאמן" : "ההערה פנימית ולא תישלח"}">${r.share ? "בתשובה" : "פנימי"}</button>${r.user_id === S.user.id || C.boss ? '<button type="button" class="cut" data-cut aria-label="מחיקת ההערה">×</button>' : ""}</li>`).join("");
    if (pins) pins.innerHTML = total() || f && f.s ? notes.filter(r => r.at >= 0 && r.v === v).map(r => `<button type="button" style="left:${(r.at / (total() || f.s) * 100).toFixed(2)}%" data-go="${r.at}" title="${esc(`${clock(r.at)} ${r.who}: ${r.body}`)}" aria-label="${esc(`${clock(r.at)}, ${r.who}: ${r.body}`)}">${esc(initial(r.who))}</button>`).join("") : "";
    $("#st", m).className = `tag ${t.state}`; $("#st", m).textContent = STATE[t.state]; if ($("#rel", m)) $("#rel", m).hidden = t.state !== "yes"; chip(); paint(); answer(notes);
  }
  m.onclick = async e => {
    const go = e.target.closest("[data-go]"), sh = e.target.closest("[data-share]"), ct = e.target.closest("[data-cut]"); if (go) { if (+go.dataset.go >= 0) { seek(+go.dataset.go); if (loaded === key && audio.paused) audio.play().catch(() => {}); } }
    else if (sh) { const id = +sh.closest("li").dataset.id; try { await call("PUT", `studio/reviews/${id}`, { share: sh.getAttribute("aria-pressed") !== "true" }); await again(); } catch (x) { C.oops(x); } } else if (ct) { try { await call("DELETE", `studio/reviews/${ct.closest("li").dataset.id}`); await again(); } catch (x) { C.oops(x); } }
  };

  /* the answer */
  let mails = [];
  function answer(notes) {
    const box = $(".answer", m), first = S.messages.find(x => x.id === t.message_id), name = ((first && first.name) || t.artist || "").trim().split(/\s+/)[0], ok = S.google.state === "ok"; if (!t.email && !first) { box.innerHTML = `<h2>תשובה לאמן</h2><p class="soft">לשיר הזה אין כתובת מייל. מוסיפים אותה תחת „פרטים”, ואז אפשר לענות מכאן.</p>`; return; }
    const L = LETTER[draft.lang], shared = notes.filter(r => r.share && r.v === v).map(r => `- ${r.at >= 0 ? `${clock(r.at)} ` : ""}${r.body}`).join("\n"), text = () => (draft.state ? `${L.hi(name)}\n\n${L[draft.state](t.title, shared)}\n\n${L.sign}` : ""), body = draft.text ?? text(), to = (first && first.email) || t.email;
    box.innerHTML = `<h2>תשובה לאמן</h2><div class="seg" role="radiogroup" aria-label="ההחלטה">${["yes", "changes", "no"].map(k => `<label><input type="radio" name="dc" value="${k}"${draft.state === k ? " checked" : ""}><span>${STATE[k]}</span></label>`).join("")}</div>
      <form${draft.state || draft.text ? "" : " hidden"}><div class="under"><div class="seg small" role="radiogroup" aria-label="שפת המייל">${[["en", "English"], ["he", "עברית"]].map(([k, n]) => `<label><input type="radio" name="lg" value="${k}"${draft.lang === k ? " checked" : ""}><span>${n}</span></label>`).join("")}</div>${draft.text !== null && draft.text !== text() ? '<button type="button" class="linky" id="redo">חזרה לנוסח המוצע</button>' : ""}</div>
      <textarea name="body" rows="13" dir="auto" maxlength="8000" aria-label="המייל לאמן">${esc(body)}</textarea><div class="go"><button class="btn main">${ok ? "שליחת המייל" : "פתיחה בתוכנת המייל"}</button><span class="soft">${ok ? `אל <bdi>${esc(to)}</bdi>, מהכתובת <bdi>${esc(S.google.email)}</bdi>` : `אל <bdi>${esc(to)}</bdi>. אחרי חיבור חשבון הגוגל, המייל יישלח ישר מכאן.`}</span></div></form>
      ${(first && first.body) || mails.length ? `<h3>ההתכתבות</h3><ul class="talk">${bubbles(first, mails)}</ul>` : ""}`;
    const f2 = $("form", box); $$("[name=dc]", box).forEach(r => r.onchange = () => { draft.state = r.value; draft.text = null; answer(notes); }); $$("[name=lg]", box).forEach(r => r.onchange = () => { draft.lang = r.value; draft.text = null; answer(notes); }); if ($("#redo", box)) $("#redo", box).onclick = () => { draft.text = null; answer(notes); };
    $("textarea", box).oninput = e => { draft.text = e.target.value; };
    f2.onsubmit = e => { e.preventDefault(); C.busy($(".main", f2), "שולח…", async () => { try {
      const subject = (first && first.subject) || L.sub(t.title), txt = $("textarea", f2).value; if (!txt.trim()) return; const r = await call("POST", "studio/reply", { track: t.id, subject, body: txt, state: draft.state, manual: !ok }); if (!ok) mailto(to, subject, txt); mails = r.mails; draft.text = null; draft.state = ""; toast(C.demo ? "נשמר. בהדגמה לא נשלח מייל אמיתי." : ok ? "המייל נשלח" : "המייל מוכן בתוכנת המייל שלך"); await again();
    } catch (x) { C.oops(x); } }); };
  }
  draw(); if (t.message_id) call("GET", `studio/talk/${t.message_id}`).then(r => { mails = r.mails; if (m.isConnected && r.mails.length) answer(said(S, t).filter(x => x.body)); const c = S.messages.find(x => x.id === t.message_id); if (c && !c.read && C.boss) { c.read = 1; call("PUT", `messages/${c.id}`, { read: true }).catch(() => {}); C.badges(); } }).catch(() => {});
}

export function view(m, C) { const id = +C.sub(), t = id && songs(C.S()).find(x => x.id === id); if (t) return page(m, C, t, -1); if (id) history.replaceState(null, "", "#/studio"); hush(); list(m, C); }
