/* Samflou portfolio — motion, player, gallery. No frameworks. */
(() => {
  'use strict';
  const root = document.documentElement;
  const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  const noMotion = root.classList.contains('no-motion') || reduceMQ.matches;
  const M = window.Motion || null;
  const A = window.anime || null;
  const conn = navigator.connection || {};
  const slowNet = !!(conn.saveData || conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g' || conn.effectiveType === '3g');

  /* ---------------- ambient loops (his artwork, rendered offline) --------------- */
  const heroV = document.getElementById('heroVideo');
  const contactV = document.getElementById('contactVideo');

  function stillify(video, host, cls) {
    if (!video || !host) return;
    const img = document.createElement('img');
    img.src = video.getAttribute('poster');
    img.alt = '';
    img.className = cls;
    img.setAttribute('aria-hidden', 'true');
    video.replaceWith(img);
  }
  const tallMQ = window.matchMedia('(max-width: 760px)');
  const pick = (v, kind) => (tallMQ.matches ? v.dataset[kind + 'Tall'] : v.dataset[kind + 'Wide']) || v.dataset[kind + 'Wide'];
  if (heroV) {
    const poster = pick(heroV, 'poster');
    if (poster) heroV.setAttribute('poster', poster);
    if (noMotion || slowNet) stillify(heroV, heroV.parentElement, 'hero-video');
    else {
      const src = pick(heroV, 'src');
      if (src) { heroV.src = src; const p = heroV.play(); if (p) p.catch(() => {}); }
    }
  }
  if (contactV) {
    if (noMotion || slowNet) stillify(contactV, contactV.parentElement, 'contact-video');
    else {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          contactV.src = contactV.dataset.src;
          const p = contactV.play(); if (p) p.catch(() => {});
          io.disconnect();
        });
      }, { rootMargin: '250px' });
      io.observe(contactV);
    }
  }

  /* ---------------- the signature writes itself (Anime.js) --------------- */
  const sigPaths = [...document.querySelectorAll('#sig path')];
  if (A && typeof A.animate === 'function' && !noMotion && sigPaths.length) {
    try {
      const lens = sigPaths.map((p) => { try { return p.getTotalLength(); } catch (e) { return 0; } });
      const total = lens.reduce((a, b) => a + (b || 1), 0) || 1;
      let start = 0;
      sigPaths.forEach((p, i) => {
        const len = lens[i] || 1;
        p.setAttribute('stroke-dasharray', len + ' ' + len);
        p.style.strokeDashoffset = len;
        const dur = Math.max(130, (len / total) * 1850);
        A.animate(p, { strokeDashoffset: [len, 0], duration: dur, delay: start, ease: 'inOutSine' });
        start += dur * 0.74;
      });
    } catch (err) {
      sigPaths.forEach((p) => { p.removeAttribute('stroke-dasharray'); p.style.strokeDashoffset = '0'; });
    }
  }

  /* ---------------- reveals + parallax (Motion) --------------- */
  const revealEls = [...document.querySelectorAll('.reveal')];
  const show = (el) => { el.style.opacity = 1; el.style.transform = 'none'; el.classList.add('in'); };

  if (M && typeof M.inView === 'function' && typeof M.animate === 'function' && !noMotion) {
    M.inView('.reveal', (el) => {
      const d = +(el.dataset.delay || 0);
      el.classList.add('in');
      M.animate(el, { opacity: [0, 1], y: [22, 0] }, { duration: 0.85, delay: d * 0.09, ease: [0.22, 0.61, 0.36, 1] });
    }, { amount: 0.1 });

    const glow = document.querySelector('.hero-glow');
    const heroHost = document.querySelector('.hero');
    if (glow && heroHost && typeof M.scroll === 'function') {
      try {
        M.scroll(
          M.animate(glow, { y: [0, 140], opacity: [0.9, 0.2] }, { ease: 'linear' }),
          { target: heroHost, offset: ['start start', 'end start'] }
        );
      } catch (err) { /* parallax is decoration */ }
    }
    const stats = document.querySelectorAll('.stat b[data-count]');
    if (stats.length) {
      M.inView('.stats', () => {
        stats.forEach((el) => {
          const to = +el.dataset.count;
          M.animate(0, to, { duration: 1.1, ease: [0.22, 0.61, 0.36, 1], onUpdate: (v) => { el.textContent = Math.round(v); } });
        });
      }, { amount: 0.4 });
    }
  } else {
    revealEls.forEach(show);
  }
  window.addEventListener('load', () => {
    setTimeout(() => revealEls.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight && !el.classList.contains('in')) show(el);
    }), 400);
  });


  /* ---------------- portrait depth card (CSS 3D, spring follow) --------------- */
  const card = document.getElementById('portraitCard');
  if (card) {
    const tilt = card.querySelector('.portrait-tilt');
    const hint = card.querySelector('.portrait-hint');
    const coarse = window.matchMedia('(pointer:coarse)').matches;
    const fine = window.matchMedia('(hover:hover) and (pointer:fine)').matches;
    if (tilt && !noMotion && !slowNet && (fine || coarse)) {
      const MAX = 11, BG = 16, FG = 4;
      const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
      let tx = 0, ty = 0, cx = 0, cy = 0, vx = 0, vy = 0, raf = 0, dragging = false, seen = true;

      if (hint) hint.textContent = coarse ? 'Drag to tilt' : 'Move to tilt';
      card.classList.add('is-live');

      const paint = () => {
        card.style.setProperty('--rx', cx.toFixed(2) + 'deg');
        card.style.setProperty('--ry', cy.toFixed(2) + 'deg');
        card.style.setProperty('--bx', (-cy * (BG / MAX)).toFixed(2) + 'px');
        card.style.setProperty('--by', (cx * (BG / MAX)).toFixed(2) + 'px');
        card.style.setProperty('--sx', (cy * (FG / MAX)).toFixed(2) + 'px');
        card.style.setProperty('--sy', (-cx * (FG / MAX)).toFixed(2) + 'px');
      };
      const step = () => {
        vx = (vx + (tx - cx) * 0.14) * 0.78;
        vy = (vy + (ty - cy) * 0.14) * 0.78;
        cx += vx; cy += vy;
        paint();
        if (Math.abs(tx - cx) < 0.02 && Math.abs(ty - cy) < 0.02 && Math.abs(vx) < 0.02 && Math.abs(vy) < 0.02) {
          cx = tx; cy = ty; paint(); raf = 0; return;
        }
        raf = requestAnimationFrame(step);
      };
      const run = () => { if (!raf) raf = requestAnimationFrame(step); };
      const aim = (e) => {
        const r = card.getBoundingClientRect();
        const nx = clamp((e.clientX - r.left) / r.width, 0, 1) * 2 - 1;
        const ny = clamp((e.clientY - r.top) / r.height, 0, 1) * 2 - 1;
        ty = nx * MAX; tx = -ny * MAX;
        card.style.setProperty('--mx', ((nx + 1) * 50).toFixed(1) + '%');
        card.style.setProperty('--my', ((ny + 1) * 50).toFixed(1) + '%');
        run();
      };
      const rest = () => { tx = 0; ty = 0; run(); };

      card.addEventListener('pointerdown', (e) => {
        dragging = true; card.classList.add('is-touched'); aim(e);
      });
      let hinted = false;
      card.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'mouse' || dragging) aim(e);
        if (!hinted) { hinted = true; setTimeout(() => card.classList.add('is-touched'), 2200); }
      });
      card.addEventListener('pointerup', () => { dragging = false; if (coarse) rest(); });
      card.addEventListener('pointercancel', () => { dragging = false; rest(); });
      card.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') rest(); });

      if (coarse && typeof DeviceOrientationEvent !== 'undefined') {
        const onOrient = (e) => {
          if (dragging || !seen || e.gamma == null || e.beta == null) return;
          ty = (clamp(e.gamma, -26, 26) / 26) * MAX;
          tx = (-clamp(e.beta - 40, -26, 26) / 26) * MAX * 0.8;
          run();
        };
        const attach = () => window.addEventListener('deviceorientation', onOrient, true);
        if (typeof DeviceOrientationEvent.requestPermission === 'function') {
          card.addEventListener('pointerdown', () => {
            DeviceOrientationEvent.requestPermission().then((r) => { if (r === 'granted') attach(); }).catch(() => {});
          }, { once: true });
        } else attach();
      }

      if ('IntersectionObserver' in window) {
        new IntersectionObserver((entries) => { seen = entries[0].isIntersecting; }, { threshold: 0.15 }).observe(card);
      }
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; }
      });
      paint();
    }
  }

  /* ---------------- nav --------------- */
  const nav = document.getElementById('nav');
  const onScroll = () => { if (nav) nav.classList.toggle('scrolled', window.scrollY > 24); };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  const burger = document.querySelector('.burger');
  if (burger) {
    burger.addEventListener('click', () => {
      const open = document.body.classList.toggle('menu-open');
      burger.setAttribute('aria-expanded', String(open));
      document.body.classList.toggle('locked', open);
    });
    document.querySelectorAll('.mobile-menu a').forEach((a) => a.addEventListener('click', () => {
      document.body.classList.remove('menu-open', 'locked');
      burger.setAttribute('aria-expanded', 'false');
    }));
  }

  const sections = [...document.querySelectorAll('section[id]')];
  const navLinks = [...document.querySelectorAll('.nav-links a')];
  if ('IntersectionObserver' in window && navLinks.length) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const id = '#' + e.target.id;
        navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === id));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach((s) => spy.observe(s));
  }

  /* ---------------- work filters + lightbox --------------- */
  const works = [...document.querySelectorAll('.work')];
  let visible = works.slice();

  document.querySelectorAll('.filter').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = btn.dataset.filter;
      document.querySelectorAll('.filter').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      visible = [];
      works.forEach((w) => {
        const match = f === 'all' || w.dataset.cat === f;
        w.classList.toggle('hidden', !match);
        if (match) visible.push(w);
      });
      if (M && !noMotion) M.animate(visible, { opacity: [0, 1], y: [10, 0] }, { duration: 0.4, delay: M.stagger(0.02) });
    });
  });

  const lb = document.getElementById('lightbox');
  const lbImg = document.getElementById('lbImg');
  const lbTitle = document.getElementById('lbTitle');
  const lbCat = document.getElementById('lbCat');
  const lbDesc = document.getElementById('lbDesc');
  const lbCount = document.getElementById('lbCount');
  let lbIndex = 0;

  function paintLB() {
    const el = visible[lbIndex];
    if (!el) return;
    lbImg.src = el.dataset.img;
    lbImg.alt = el.dataset.title || '';
    lbTitle.textContent = el.dataset.title || '';
    lbCat.textContent = el.dataset.catLabel || '';
    lbDesc.textContent = el.dataset.desc || '';
    lbCount.textContent = (lbIndex + 1) + ' / ' + visible.length;
  }
  function openLB(el) {
    if (!lb) return;
    lbIndex = visible.indexOf(el);
    paintLB();
    lb.classList.add('open');
    document.body.classList.add('locked');
    document.getElementById('lbClose').focus();
  }
  function closeLB() { if (!lb) return; lb.classList.remove('open'); document.body.classList.remove('locked'); }
  function step(n) { if (!visible.length) return; lbIndex = (lbIndex + n + visible.length) % visible.length; paintLB(); }

  works.forEach((w) => w.addEventListener('click', () => openLB(w)));
  if (lb) {
    document.getElementById('lbClose').addEventListener('click', closeLB);
    document.getElementById('lbPrev').addEventListener('click', () => step(-1));
    document.getElementById('lbNext').addEventListener('click', () => step(1));
    lb.addEventListener('click', (e) => { if (e.target === lb || e.target.classList.contains('lb-stage')) closeLB(); });
    document.addEventListener('keydown', (e) => {
      if (!lb.classList.contains('open')) return;
      if (e.key === 'Escape') closeLB();
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    });
  }

  /* ---------------- beat player --------------- */
  const player = document.getElementById('player');
  const beatEls = [...document.querySelectorAll('.beat')];
  let current = null;

  function stopCurrent() {
    if (current) {
      current.classList.remove('playing');
      const bar = current.querySelector('.beat-bar i');
      if (bar) bar.style.width = '0%';
      current = null;
    }
    if (player) player.pause();
  }
  beatEls.forEach((li) => {
    const btn = li.querySelector('.beat-play');
    if (!btn) return;
    btn.addEventListener('click', () => {
      if (current === li) {
        if (player.paused) { player.play().catch(() => {}); li.classList.add('playing'); }
        else { player.pause(); li.classList.remove('playing'); }
        return;
      }
      stopCurrent();
      player.src = li.dataset.src;
      current = li;
      li.classList.add('playing');
      const p = player.play();
      if (p) p.catch(() => { li.classList.remove('playing'); current = null; });
    });
  });
  if (player) {
    player.addEventListener('timeupdate', () => {
      if (!current) return;
      const bar = current.querySelector('.beat-bar i');
      const d = player.duration || 15;
      if (bar) bar.style.width = Math.min(100, (player.currentTime / d) * 100).toFixed(2) + '%';
    });
    player.addEventListener('ended', stopCurrent);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopCurrent(); });
})();
