/* Samflou — label landing page interactions
   - portal hero bound to scroll position (reversible)
   - entry reveals fire once and never un-reveal
   - throwable card deck (pointer, keyboard, touch)
   - respects prefers-reduced-motion; the no-JS render is the finished page */

(function () {
  "use strict";

  var root = document.documentElement;
  var motionOn = root.classList.contains("js-motion");
  var reduce = false;
  try {
    reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) {
    reduce = false;
  }

  /* ---------- portal: scroll-bound, plays both ways ---------- */

  if (motionOn && !reduce) {
    var hero = document.querySelector(".hero");
    var statement = document.querySelector(".statement-sec");
    var ticking = false;

    var clamp = function (v, a, b) {
      return v < a ? a : v > b ? b : v;
    };

    var update = function () {
      ticking = false;
      var vh = window.innerHeight;

      if (hero) {
        var r = hero.getBoundingClientRect();
        var span = hero.offsetHeight - vh;
        var p = span > 0 ? clamp(-r.top / span, 0, 1) : 0;
        root.style.setProperty("--p", p.toFixed(4));
      }

      if (statement) {
        var s = statement.getBoundingClientRect();
        var sp = clamp((vh - s.top) / (vh + s.height), 0, 1);
        root.style.setProperty("--s", sp.toFixed(4));
      }
    };

    var onScroll = function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();

    /* ---------- entry reveals: once, never reversed ---------- */

    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("in");
              io.unobserve(entry.target);
            }
          });
        },
        { rootMargin: "0px 0px -10% 0px", threshold: 0.08 }
      );
      document.querySelectorAll(".reveal").forEach(function (el) {
        io.observe(el);
      });
    } else {
      document.querySelectorAll(".reveal").forEach(function (el) {
        el.classList.add("in");
      });
    }
  }


  /* ---------- work filters ---------- */

  var chips = Array.prototype.slice.call(document.querySelectorAll(".chip"));
  var works = Array.prototype.slice.call(document.querySelectorAll(".work"));

  chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      var want = chip.getAttribute("data-filter");
      chips.forEach(function (c) {
        c.setAttribute("aria-pressed", c === chip ? "true" : "false");
      });
      works.forEach(function (w) {
        var show = want === "all" || w.getAttribute("data-cat") === want;
        if (show) {
          w.removeAttribute("hidden");
        } else {
          w.setAttribute("hidden", "");
        }
      });
    });
  });

  /* ---------- beat previews ---------- */

  var player = new Audio();
  player.preload = "none";
  var playingBtn = null;

  function stopAudio() {
    player.pause();
    player.currentTime = 0;
    if (playingBtn) {
      playingBtn.setAttribute("aria-pressed", "false");
      playingBtn = null;
    }
  }

  Array.prototype.slice.call(document.querySelectorAll(".bplay")).forEach(function (btn) {
    btn.addEventListener("click", function () {
      var src = btn.getAttribute("data-src");
      if (playingBtn === btn) {
        stopAudio();
        return;
      }
      stopAudio();
      player.src = src;
      player.play().then(function () {
        playingBtn = btn;
        btn.setAttribute("aria-pressed", "true");
      }).catch(function () {
        stopAudio();
      });
    });
  });

  player.addEventListener("ended", stopAudio);

  /* ---------- throwable deck ---------- */

  var deck = document.querySelector(".deck");
  if (!deck) return;

  var cards = Array.prototype.slice.call(deck.querySelectorAll(".card"));
  var dots = Array.prototype.slice.call(
    document.querySelectorAll(".deck-dots button")
  );
  var counter = document.querySelector(".deck-count");
  var order = cards.map(function (_, i) {
    return i;
  });
  var busy = false;
  var dragging = false;
  var startX = 0;
  var dx = 0;
  var moved = false;
  var dragPointer = null;

  var ease = reduce ? "none" : "transform .42s cubic-bezier(.3,.7,.35,1), opacity .42s";
  var settle = reduce ? "none" : "transform .4s cubic-bezier(.2,.7,.2,1)";

  function pad2(n) {
    return (n < 10 ? "0" : "") + n;
  }

  function layout(animate) {
    var total = order.length;
    var wide = deck.getBoundingClientRect().width;
    var step = wide < 420 ? 6 : 9;
    order.forEach(function (cardIndex, pos) {
      var el = cards[cardIndex];
      var depth = Math.min(pos, 6);
      el.style.transition = animate ? settle : "none";
      el.style.transform =
        "translate(" + depth * step + "px," + depth * -step * 1.1 + "px) rotate(" +
        depth * 1.5 + "deg) scale(" + (1 - depth * 0.022).toFixed(4) + ")";
      el.style.zIndex = String(200 - pos);
      el.style.opacity = pos > 6 ? "0" : "1";
      el.style.pointerEvents = pos === 0 ? "auto" : "none";
      el.setAttribute("aria-hidden", pos === 0 ? "false" : "true");
    });
    dots.forEach(function (b, i) {
      if (i === order[0]) {
        b.setAttribute("aria-current", "true");
      } else {
        b.removeAttribute("aria-current");
      }
    });
    if (counter) {
      counter.textContent = pad2(order[0] + 1) + " / " + pad2(total);
    }
  }

  function throwTop(dir) {
    if (busy || order.length < 2) return;
    busy = true;
    var el = cards[order[0]];
    var w = deck.getBoundingClientRect().width;
    el.style.transition = ease;
    el.style.transform =
      "translate(" + dir * w * 1.25 + "px,-46px) rotate(" + dir * 18 + "deg) scale(1)";
    el.style.opacity = "0";
    window.setTimeout(function () {
      order.push(order.shift());
      layout(false);
      busy = false;
    }, reduce ? 0 : 420);
  }

  function stepBack() {
    if (busy || order.length < 2) return;
    busy = true;
    order.unshift(order.pop());
    layout(true);
    window.setTimeout(function () {
      busy = false;
    }, reduce ? 0 : 430);
  }

  function showIndex(i) {
    if (busy) return;
    var at = order.indexOf(i);
    if (at <= 0) return;
    order = order.slice(at).concat(order.slice(0, at));
    layout(true);
  }

  deck.addEventListener("pointerdown", function (e) {
    if (busy) return;
    dragging = true;
    moved = false;
    startX = e.clientX;
    dx = 0;
    dragPointer = e.pointerId;
    try {
      deck.setPointerCapture(e.pointerId);
    } catch (err) {}
    cards[order[0]].style.transition = "none";
  });

  deck.addEventListener("pointermove", function (e) {
    if (!dragging) return;
    dx = e.clientX - startX;
    if (Math.abs(dx) > 6) moved = true;
    var el = cards[order[0]];
    el.style.transform =
      "translate(" + dx + "px," + Math.abs(dx) * -0.05 + "px) rotate(" +
      dx / 16 + "deg) scale(1.02)";
  });

  function endDrag() {
    if (!dragging) return;
    dragging = false;
    var el = cards[order[0]];
    var w = deck.getBoundingClientRect().width;
    if (Math.abs(dx) > w * 0.1) {
      throwTop(dx > 0 ? 1 : -1);
    } else {
      el.style.transition = settle;
      el.style.transform = "translate(0,0) rotate(0deg) scale(1)";
      window.setTimeout(function () {
        if (!busy) layout(false);
      }, reduce ? 0 : 400);
    }
    dx = 0;
    if (dragPointer !== null) {
      try {
        deck.releasePointerCapture(dragPointer);
      } catch (err) {}
      dragPointer = null;
    }
  }

  deck.addEventListener("pointerup", endDrag);
  deck.addEventListener("pointercancel", endDrag);
  deck.addEventListener("lostpointercapture", endDrag);

  deck.addEventListener(
    "click",
    function (e) {
      if (moved) {
        e.preventDefault();
        e.stopPropagation();
        moved = false;
      }
    },
    true
  );

  deck.addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      throwTop(1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      stepBack();
    }
  });

  dots.forEach(function (b, i) {
    b.addEventListener("click", function () {
      showIndex(i);
    });
  });

  layout(false);
})();
