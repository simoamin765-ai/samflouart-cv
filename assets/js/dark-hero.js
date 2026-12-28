/* Dark portal intro: scroll-bound, reversible.
   The section renders finished without this file; the .dh-motion class
   (set inline in <head> when motion is allowed) turns the animation on. */

(function () {
  "use strict";

  var root = document.documentElement;
  if (!root.classList.contains("dh-motion")) return;

  var hero = document.querySelector(".dh");
  if (!hero) return;

  var ticking = false;
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };

  function update() {
    ticking = false;
    var rect = hero.getBoundingClientRect();
    var span = hero.offsetHeight - window.innerHeight;
    var p = span > 0 ? clamp(-rect.top / span, 0, 1) : 0;
    hero.style.setProperty("--dh-p", p.toFixed(4));
  }

  function onScroll() {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(update);
    }
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  update();
})();
