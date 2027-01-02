/* Samflou portfolio — theme B motion layer.
   Spotlight, ambient loop, scroll-linked work cards, low-end response.
   Everything here is decoration: it fails silently and never touches layout. */
(() => {
  'use strict';
  const root = document.documentElement;
  const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  const RM = () => root.classList.contains('no-motion');
  const coarse = window.matchMedia('(hover: none)').matches;

  /* ---------------- cursor spotlight ---------------- */
  const light = document.getElementById('cursorLight');
  if (light && !RM()) {
    const W = () => window.innerWidth;
    const H = () => window.innerHeight;
    let tx = W() * 0.5, ty = H() * 0.34;
    let x = tx, y = ty;
    let raf = 0, drift = 0, drifting = coarse, painted = false;

    const paint = () => {
      light.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      if (!painted) { painted = true; light.classList.add('on'); }
    };

    const step = () => {
      raf = 0;
      if (drifting) {
        drift += 0.0035;
        tx = W() * (0.5 + 0.33 * Math.sin(drift));
        ty = H() * (0.45 + 0.25 * Math.sin(drift * 0.73 + 1.1));
      }
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      paint();
      const settled = !drifting && Math.abs(tx - x) < 0.4 && Math.abs(ty - y) < 0.4;
      if (settled) { x = tx; y = ty; paint(); return; }
      raf = requestAnimationFrame(step);
    };
    const run = () => { if (!raf) raf = requestAnimationFrame(step); };

    if (!coarse) {
      window.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        drifting = false;
        tx = e.clientX;
        ty = e.clientY;
        run();
      }, { passive: true });
      window.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') return;
        drifting = false; tx = e.clientX; ty = e.clientY; run();
      }, { passive: true });
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
      } else run();
    });
    run();
  }

  /* ---------------- ambient loop behind the about section ---------------- */
  const loop = document.getElementById('loopVideo');
  if (loop) {
    if (RM()) {
      loop.removeAttribute('autoplay');
      loop.pause();
    } else if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            const p = loop.play();
            if (p && p.catch) p.catch(() => {});
          } else {
            loop.pause();
          }
        });
      }, { threshold: 0.05, rootMargin: '160px' });
      io.observe(loop);
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) loop.pause();
    });
  }

  /* ---------------- scroll-linked scale + blur on the work cards ---------------- */
  const cards = Array.prototype.slice.call(document.querySelectorAll('.work .work-img'));
  if (cards.length && !RM()) {
    let ticking = false;
    const update = () => {
      ticking = false;
      const vh = window.innerHeight;
      const start = vh * 1.0;
      const end = vh * 0.68;
      for (let i = 0; i < cards.length; i++) {
        const el = cards[i];
        const r = el.getBoundingClientRect();
        if (r.bottom < -240 || r.top > vh + 240) continue;
        let p = (start - r.top) / (start - end);
        p = p < 0 ? 0 : p > 1 ? 1 : p;
        const s = 0.9 + 0.1 * p;
        const blur = (1 - p) * 5;
        el.style.transform = 'scale(' + s.toFixed(4) + ')';
        el.style.filter = blur > 0.25 ? 'blur(' + blur.toFixed(2) + 'px)' : 'none';
        el.style.opacity = (0.45 + 0.55 * p).toFixed(3);
      }
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    window.addEventListener('load', onScroll);
    update();
  }

  /* ---------------- low end, from his own beats ---------------- */
  const player = document.getElementById('player');
  let actx = null, analyser = null, bins = null, srcNode = null;
  let bassRaf = 0, bass = 0, faded = 0;

  const setBass = (v) => {
    root.style.setProperty('--bass', (v < 0.001 ? 0 : v).toFixed(3));
  };

  const graph = () => {
    if (actx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      actx = new AC();
      analyser = actx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.6;
      srcNode = actx.createMediaElementSource(player);
      srcNode.connect(analyser);
      analyser.connect(actx.destination);
      bins = new Uint8Array(analyser.frequencyBinCount);
      return true;
    } catch (err) {
      actx = null; analyser = null; srcNode = null; bins = null;
      return false;
    }
  };

  let avg = -1;

  const tick = () => {
    bassRaf = 0;
    if (!analyser) return;
    analyser.getByteFrequencyData(bins);
    let sum = 0;
    for (let i = 1; i <= 4; i++) sum += bins[i];
    const raw = (sum / 4) / 255;
    /* move with the beat, not with the loudness: measure the low end
       against a slow baseline so every kick lifts the page and the gaps
       between them let it settle. */
    if (avg < 0) avg = raw;
    avg = avg * 0.985 + raw * 0.015;
    const dev = raw - avg;
    const target = dev < 0.02 ? 0 : Math.min(1, (dev - 0.02) / 0.35);
    bass += (target - bass) * 0.18;
    setBass(bass);
    if (window.__bassDebug) window.__bassDebug.push([+raw.toFixed(3), +avg.toFixed(3), +dev.toFixed(3), +bass.toFixed(3)]);
    bassRaf = requestAnimationFrame(tick);
  };

  const startBass = () => {
    if (RM() || !player) return;
    if (location.search.indexOf('bassdebug') > -1) window.__bassDebug = window.__bassDebug || [];
    if (!graph()) return;
    try { if (actx.state === 'suspended') actx.resume(); } catch (err) { /* autoplay policy may block resume; the page just stays still */ }
    if (!bassRaf) bassRaf = requestAnimationFrame(tick);
  };

  const stopBass = () => {
    if (bassRaf) { cancelAnimationFrame(bassRaf); bassRaf = 0; }
    if (faded) return;
    faded = 1;
    const ease = () => {
      bass *= 0.8;
      if (bass < 0.004) { bass = 0; setBass(0); faded = 0; return; }
      setBass(bass);
      requestAnimationFrame(ease);
    };
    requestAnimationFrame(ease);
  };

  if (player) {
    player.addEventListener('play', startBass);
    player.addEventListener('pause', stopBass);
    player.addEventListener('ended', stopBass);
    player.addEventListener('emptied', stopBass);
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopBass(); });
  }
})();
