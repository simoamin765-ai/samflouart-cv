/* =========================================================
   Samflou — keys. Twelve keys cut from "Seraq".
   Self-contained: builds its own audio graph, no libraries.
   ========================================================= */
(function () {
  "use strict";

  var section = document.getElementById("keys");
  var padsEl = document.getElementById("kxPads");
  if (!section || !padsEl) return;

  /* ---------- the scale ---------- */
  var SCALE = [
    { name: "D3", semi: 0 },  { name: "F3", semi: 3 },  { name: "G3", semi: 5 },  { name: "A3", semi: 7 },
    { name: "C4", semi: 10 }, { name: "D4", semi: 12 }, { name: "F4", semi: 15 }, { name: "G4", semi: 17 },
    { name: "A4", semi: 19 }, { name: "C5", semi: 22 }, { name: "D5", semi: 24 }, { name: "F5", semi: 27 }
  ];
  var ROWS = [[8, 9, 10, 11], [4, 5, 6, 7], [0, 1, 2, 3]];
  var KEYMAP = { q: 8, w: 9, e: 10, r: 11, a: 4, s: 5, d: 6, f: 7, z: 0, x: 1, c: 2, v: 3 };
  var SRC = {
    d3: "assets/audio/keys/d3.mp3",
    d4: "assets/audio/keys/d4.mp3",
    d5: "assets/audio/keys/d5.mp3",
    drone: "assets/audio/keys/drone.mp3"
  };

  function sampleFor(semi) {
    if (semi >= 24) return { key: "d5", base: 24 };
    if (semi >= 12) return { key: "d4", base: 12 };
    return { key: "d3", base: 0 };
  }

  /* ---------- build the pads ---------- */
  var padEls = [];
  ROWS.forEach(function (row) {
    row.forEach(function (idx) {
      var b = document.createElement("button");
      b.className = "kx-pad";
      b.type = "button";
      b.dataset.idx = idx;
      b.setAttribute("aria-label", "Key " + SCALE[idx].name);
      var s = document.createElement("span");
      s.textContent = SCALE[idx].name;
      b.appendChild(s);
      padsEl.appendChild(b);
      padEls[idx] = b;
    });
  });

  var recBtn = document.getElementById("kxRec");
  var recLbl = document.getElementById("kxRecLbl");
  var playBtn = document.getElementById("kxPlay");
  var padBtn = document.getElementById("kxPad");
  var timeEl = document.getElementById("kxTime");
  var hintEl = document.getElementById("kxHint");

  /* ---------- audio ---------- */
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null, send = null, buffers = {};
  var ready = false, pending = -1;
  var voices = [];
  var drone = null, droneGain = null;
  var padWanted = false;
  var raw = {};           // fetched bytes, before decode
  var fetching = false, decoding = false;

  function prefetch() {
    if (fetching || !window.fetch) return;
    fetching = true;
    Object.keys(SRC).forEach(function (k) {
      fetch(SRC[k])
        .then(function (r) { if (!r.ok) throw new Error(k + " " + r.status); return r.arrayBuffer(); })
        .then(function (ab) { raw[k] = ab; })
        .catch(function () { fetching = false; });
    });
  }

  function makeReverbIR(seconds, decay) {
    var rate = ctx.sampleRate, len = Math.floor(rate * seconds);
    var buf = ctx.createBuffer(2, len, rate);
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch), last = 0;
      for (var i = 0; i < len; i++) {
        var t = i / len;
        var n = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
        last = last * 0.62 + n * 0.38;
        d[i] = last * (i < rate * 0.012 ? i / (rate * 0.012) : 1);
      }
    }
    return buf;
  }

  function initAudio() {
    if (ctx) return;
    ctx = new AC({ latencyHint: "interactive" });
    if (navigator.audioSession) { try { navigator.audioSession.type = "playback"; } catch (e) { /* audioSession is optional; older browsers throw on assignment */ } }

    master = ctx.createGain();
    master.gain.value = 0.82;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 3;
    comp.attack.value = 0.004; comp.release.value = 0.22;
    master.connect(comp);
    comp.connect(ctx.destination);

    var reverb = ctx.createConvolver();
    reverb.buffer = makeReverbIR(2.6, 2.9);
    var wet = ctx.createGain(); wet.gain.value = 0.42;
    send = ctx.createGain(); send.gain.value = 1;
    var sendHP = ctx.createBiquadFilter(); sendHP.type = "highpass"; sendHP.frequency.value = 220;
    send.connect(sendHP); sendHP.connect(reverb); reverb.connect(wet); wet.connect(master);
  }

  function decodeAll() {
    if (ready || decoding || !ctx) return;
    decoding = true;
    prefetch();
    var keys = Object.keys(SRC);
    var done = 0;
    keys.forEach(function (k) {
      var p = raw[k] ? Promise.resolve(raw[k]) : fetch(SRC[k]).then(function (r) { return r.arrayBuffer(); });
      p.then(function (ab) {
        return new Promise(function (res, rej) {
          ctx.decodeAudioData(ab, res, function (e) { rej(e || new Error("decode")); });
        });
      }).then(function (buf) {
        buffers[k] = buf;
      }).catch(function () {}).then(function () {
        if (++done === keys.length) {
          ready = true;
          if (pending > -1) { var i = pending; pending = -1; noteOn(i); }
          if (padWanted && padBtn) { padWanted = false; togglePad(); }
        }
      });
    });
  }

  function unlock() {
    initAudio();
    if (ctx.state !== "running") ctx.resume();
    decodeAll();
  }

  function noteOn(idx) {
    if (!ready) { pending = idx; return; }
    var note = SCALE[idx];
    var pick = sampleFor(note.semi);
    var buf = buffers[pick.key];
    if (!buf) return;
    var now = ctx.currentTime + 0.001;

    var src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.pow(2, (note.semi - pick.base) / 12);
    if (src.detune) src.detune.value = (Math.random() * 8 - 4);

    var g = ctx.createGain();
    var peak = 0.68;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(peak, now + 0.006);
    g.gain.exponentialRampToValueAtTime(peak * 0.42, now + 1.15);

    src.connect(g);
    g.connect(master);
    g.connect(send);
    src.start(now);

    var v = { idx: idx, src: src, gain: g, released: false };
    src.onended = function () { var k = voices.indexOf(v); if (k > -1) voices.splice(k, 1); };
    voices.push(v);
    if (voices.length > 14) releaseVoice(voices[0], 0.08);
    return v;
  }

  function releaseVoice(v, tc) {
    if (!v || v.released) return;
    v.released = true;
    var t = ctx.currentTime;
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setValueAtTime(Math.max(v.gain.gain.value, 0.0001), t);
    v.gain.gain.exponentialRampToValueAtTime(0.0001, t + (tc || 0.34));
    try { v.src.stop(t + (tc || 0.34) + 0.02); } catch (e) { /* already stopped or never started: nothing to release */ }
  }

  function noteOff(idx) {
    for (var i = voices.length - 1; i >= 0; i--) {
      if (voices[i].idx === idx && !voices[i].released) releaseVoice(voices[i]);
    }
  }

  /* ---------- the pad underneath ---------- */
  function togglePad() {
    unlock();
    var on = padBtn.getAttribute("aria-pressed") === "true";
    if (on) {
      padBtn.setAttribute("aria-pressed", "false");
      padBtn.classList.remove("on");
      if (droneGain) {
        var t = ctx.currentTime;
        droneGain.gain.cancelScheduledValues(t);
        droneGain.gain.setValueAtTime(droneGain.gain.value, t);
        droneGain.gain.linearRampToValueAtTime(0.0001, t + 0.7);
      }
      return;
    }
    if (!buffers.drone) { padWanted = true; decodeAll(); return; }
    if (!drone) {
      drone = ctx.createBufferSource();
      drone.buffer = buffers.drone;
      drone.loop = true;
      var lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.value = 520; lp.Q.value = 0.4;
      droneGain = ctx.createGain();
      droneGain.gain.value = 0.0001;
      drone.connect(lp); lp.connect(droneGain); droneGain.connect(master); droneGain.connect(send);
      drone.start();
    }
    padBtn.setAttribute("aria-pressed", "true");
    padBtn.classList.add("on");
    var t2 = ctx.currentTime;
    droneGain.gain.cancelScheduledValues(t2);
    droneGain.gain.setValueAtTime(Math.max(droneGain.gain.value, 0.0001), t2);
    droneGain.gain.linearRampToValueAtTime(0.085, t2 + 1.1);
  }

  /* ---------- touch / mouse ---------- */
  var active = {};

  function press(el) {
    var idx = parseInt(el.dataset.idx, 10);
    unlock();
    el.classList.add("on");
    noteOn(idx);
    if (recording) recStartEvent(idx);
    if (hintEl && !hintEl.classList.contains("gone")) hintEl.classList.add("gone");
  }
  function release(el) {
    el.classList.remove("on");
    noteOff(parseInt(el.dataset.idx, 10));
    if (recording) recEndEvent(parseInt(el.dataset.idx, 10));
  }

  padsEl.addEventListener("pointerdown", function (e) {
    var el = e.target.closest ? e.target.closest(".kx-pad") : null;
    if (!el) return;
    e.preventDefault();
    active[e.pointerId] = el;
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* pointer may already be gone; the pad still plays */ }
    press(el);
  });
  function endPointer(e) {
    var el = active[e.pointerId];
    if (!el) return;
    delete active[e.pointerId];
    release(el);
  }
  padsEl.addEventListener("pointerup", endPointer);
  padsEl.addEventListener("pointercancel", endPointer);
  padsEl.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  document.addEventListener("keydown", function (e) {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.body.classList.contains("locked")) return;
    var t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    var k = e.key.toLowerCase();
    if (!(k in KEYMAP)) return;
    var el = padEls[KEYMAP[k]];
    if (!el || el.classList.contains("on")) return;
    e.preventDefault();
    press(el);
  });
  document.addEventListener("keyup", function (e) {
    var k = e.key.toLowerCase();
    if (!(k in KEYMAP)) return;
    var el = padEls[KEYMAP[k]];
    if (el) release(el);
  });

  /* ---------- record / play ---------- */
  var recording = false, recStart = 0, recEvents = [], recTimer = null;
  var playTimers = [];

  function fmt(ms) {
    var s = Math.max(0, Math.round(ms / 1000));
    return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2);
  }
  function recStartEvent(idx) {
    recEvents.push({ idx: idx, t: performance.now() - recStart, d: 0 });
  }
  function recEndEvent(idx) {
    for (var i = recEvents.length - 1; i >= 0; i--) {
      if (recEvents[i].idx === idx && recEvents[i].d === 0) {
        recEvents[i].d = Math.max(120, performance.now() - recStart - recEvents[i].t);
        return;
      }
    }
  }
  function startRec() {
    unlock();
    stopPlayback();
    recording = true;
    recStart = performance.now();
    recEvents = [];
    recBtn.classList.add("on");
    recLbl.textContent = "Stop";
    playBtn.disabled = true;
    recTimer = setInterval(function () {
      var el = performance.now() - recStart;
      timeEl.textContent = fmt(el);
      if (el > 45000) stopRec();
    }, 200);
  }
  function stopRec() {
    recording = false;
    clearInterval(recTimer);
    recBtn.classList.remove("on");
    recLbl.textContent = "Rec";
    playBtn.disabled = recEvents.length === 0;
    if (recEvents.length) {
      var last = recEvents[recEvents.length - 1];
      timeEl.textContent = fmt(last.t + last.d);
    } else {
      timeEl.textContent = "0:00";
    }
  }
  function stopPlayback() {
    playTimers.forEach(clearTimeout);
    playTimers = [];
    padEls.forEach(function (el) { if (el) el.classList.remove("on"); });
  }
  function playRec() {
    if (recording) stopRec();
    if (!recEvents.length) return;
    stopPlayback();
    unlock();
    recEvents.forEach(function (ev) {
      playTimers.push(setTimeout(function () {
        var el = padEls[ev.idx];
        if (el) el.classList.add("on");
        noteOn(ev.idx);
        playTimers.push(setTimeout(function () {
          if (el) el.classList.remove("on");
          noteOff(ev.idx);
        }, ev.d));
      }, ev.t));
    });
  }

  recBtn.addEventListener("click", function () { unlock(); if (recording) stopRec(); else startRec(); });
  playBtn.addEventListener("click", playRec);
  padBtn.addEventListener("click", togglePad);

  /* ---------- load only when the section gets close ---------- */
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { prefetch(); io.disconnect(); }
      });
    }, { rootMargin: "400px" });
    io.observe(section);
  } else {
    prefetch();
  }
})();
