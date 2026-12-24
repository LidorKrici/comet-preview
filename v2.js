/* Comet Collective — v2 interactions: starry sky, click-to-load radio & videos, 3D tilt */
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Starry sky with shooting stars ---------- */
  const cv = document.getElementById("sky");
  if (cv) {
    const ctx = cv.getContext("2d");
    let W, H, stars = [], meteors = [], dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      W = cv.width = innerWidth * dpr; H = cv.height = innerHeight * dpr;
      const n = Math.round((innerWidth * innerHeight) / 5000);
      stars = Array.from({ length: n }, () => ({
        x: Math.random() * W, y: Math.random() * H,
        r: (Math.random() * 1.1 + 0.2) * dpr,
        a: Math.random(), s: Math.random() * 0.015 + 0.003,
        red: Math.random() < 0.08
      }));
    };
    const spawn = () => {
      const fromLeft = Math.random() < 0.5;
      meteors.push({
        x: Math.random() * W * 0.8 + W * 0.1, y: Math.random() * H * 0.35,
        vx: (fromLeft ? 1 : -1) * (6 + Math.random() * 5) * dpr,
        vy: (3 + Math.random() * 3) * dpr,
        life: 0, max: 60 + Math.random() * 40,
        red: Math.random() < 0.45
      });
    };
    let next = 40;
    const frame = () => {
      ctx.clearRect(0, 0, W, H);
      for (const s of stars) {
        s.a += s.s; const tw = 0.35 + Math.abs(Math.sin(s.a)) * 0.65;
        ctx.globalAlpha = tw;
        ctx.fillStyle = s.red ? "#ff6b6b" : "#ffffff";
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (--next <= 0) { spawn(); next = 70 + Math.random() * 160; }
      meteors = meteors.filter(m => m.life < m.max);
      for (const m of meteors) {
        m.life++; m.x += m.vx; m.y += m.vy;
        const fade = 1 - m.life / m.max, len = 18;
        const g = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * len, m.y - m.vy * len);
        g.addColorStop(0, m.red ? `rgba(255,90,90,${fade})` : `rgba(255,255,255,${fade})`);
        g.addColorStop(0.3, m.red ? `rgba(163,25,26,${fade * 0.6})` : `rgba(255,200,200,${fade * 0.4})`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.strokeStyle = g; ctx.lineWidth = 2 * dpr; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x - m.vx * len, m.y - m.vy * len); ctx.stroke();
        ctx.fillStyle = `rgba(255,255,255,${fade})`;
        ctx.beginPath(); ctx.arc(m.x, m.y, 1.6 * dpr, 0, 6.283); ctx.fill();
      }
      if (!reduce) requestAnimationFrame(frame);
    };
    resize(); addEventListener("resize", resize); frame();
  }

  /* ---------- Radio: loads Spotify only after a click (no autoplay) ---------- */
  const radio = document.getElementById("radio");
  if (radio) radio.addEventListener("click", () => {
    if (radio.classList.contains("loaded")) return;
    radio.classList.add("loaded");
    radio.innerHTML = `<iframe src="https://open.spotify.com/embed/playlist/5T09gkFZICaeryn95zBhck?theme=0" title="Comet Collective playlist"
      allow="clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>`;
  }, { once: true });

  /* ---------- YouTube: thumbnail first, player loads on click ---------- */
  document.querySelectorAll(".yt").forEach(el => {
    const id = el.dataset.id, start = el.dataset.start;
    el.style.backgroundImage = `url(https://i.ytimg.com/vi/${id}/hqdefault.jpg)`;
    const load = () => {
      if (el.classList.contains("loaded")) return;
      el.classList.add("loaded");
      const q = new URLSearchParams({ autoplay: 1, rel: 0 });
      if (start) q.set("start", start);
      el.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${id}?${q}" title="YouTube video"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
    };
    el.addEventListener("click", load);
    el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); load(); } });
  });

  /* ---------- Subtle 3D tilt on the main cover ---------- */
  const wrap = document.querySelector(".tilt-wrap");
  if (wrap && !reduce && matchMedia("(hover:hover)").matches) {
    const c = wrap.firstElementChild;
    wrap.addEventListener("mousemove", e => {
      const r = wrap.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      c.style.transform = `rotateY(${x * 12}deg) rotateX(${-y * 12}deg) scale(1.02)`;
    });
    wrap.addEventListener("mouseleave", () => { c.style.transform = ""; });
  }
})();
