/* Samflou portfolio — parallax stars for the hero.
   Plain JS port of a React/Tailwind starfield component: three layers of
   pixel stars drawn as box-shadows, each duplicated one 2000px span below
   so the drift loops seamlessly. Decoration only: it never touches layout
   and it fails silently.
   Revert: delete this file, the .dh-stars block in dark-hero.css and the
   .dh-stars div in index.html. */
(function () {
  'use strict';

  var host = document.querySelector('.dh-stars');
  if (!host) return;

  var SPAN = 2000;

  /* counts and speeds from the reference component, trimmed for phones */
  var LAYERS = [
    { count: 700, size: 1, duration: 50, color: 'rgba(214,226,240,.85)' },
    { count: 200, size: 2, duration: 100, color: 'rgba(230,238,247,.9)' },
    { count: 100, size: 3, duration: 150, color: 'rgba(255,255,255,.95)' }
  ];
  var MOBILE = [
    { count: 260, size: 1, duration: 50, color: 'rgba(214,226,240,.85)' },
    { count: 90, size: 2, duration: 100, color: 'rgba(230,238,247,.9)' },
    { count: 45, size: 3, duration: 150, color: 'rgba(255,255,255,.95)' }
  ];

  var builtWidth = 0;

  function build() {
    var w = host.clientWidth || window.innerWidth;
    if (!w) return;
    builtWidth = w;
    var layers = w < 760 ? MOBILE : LAYERS;

    while (host.firstChild) host.removeChild(host.firstChild);

    for (var i = 0; i < layers.length; i++) {
      var L = layers[i];
      var el = document.createElement('i');
      el.style.width = L.size + 'px';
      el.style.height = L.size + 'px';
      el.style.animationDuration = L.duration + 's';
      var shadows = [];
      for (var s = 0; s < L.count; s++) {
        var x = Math.round(Math.random() * w);
        var y = Math.round(Math.random() * SPAN);
        shadows.push(x + 'px ' + y + 'px 0 0 ' + L.color);
        shadows.push(x + 'px ' + (y + SPAN) + 'px 0 0 ' + L.color);
      }
      el.style.boxShadow = shadows.join(',');
      host.appendChild(el);
    }
  }

  build();

  /* rebuild only when the width really changes: a resize storm would
     repaint 2000 shadows for nothing */
  var t = 0;
  window.addEventListener('resize', function () {
    clearTimeout(t);
    t = setTimeout(function () {
      if (Math.abs((host.clientWidth || window.innerWidth) - builtWidth) > 80) build();
    }, 400);
  }, { passive: true });

  /* stop the animation while the hero is off-screen */
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      host.classList.toggle('is-paused', !entries[0].isIntersecting);
    }, { threshold: 0 }).observe(host);
  }
})();
