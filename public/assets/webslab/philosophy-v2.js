/* WEBSLAB_PHILOSOPHY_V2_20261209 — 메인 '웹스랩 철학' 섹션
   배경은 three.js 홀로그램 지구본(philosophy-globe-v2.js — 2026-12-09 사용자가 준 데모를 섹션 배경으로 옮긴 것.
   원본 소스는 레포 scripts/philosophy-globe.src.mjs, `pnpm build:globe`로 묶는다. 이 폴더의 묶음 파일을 직접 고치지 말 것).
   이 파일은 가벼운 길잡이만 한다:
   - 섹션이 보이면 글자가 순서대로 나타난다.
   - 지구본 묶음(약 600KB)은 섹션이 가까워졌을 때만 받는다 — 페이지를 열자마자 받지 않는다.
   - WebGL2가 없거나 묶음을 못 받으면 CSS 빛(::after)이 지구 자리를 채운다. */
(function () {
  'use strict';
  var root = document.querySelector('.ws-philo');
  if (!root) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ── 나타나기 — 섹션이 보이면 글자가 순서대로 ── */
  if ('IntersectionObserver' in window && !reduce.matches) {
    root.classList.add('has-reveal');
    var ro = new IntersectionObserver(function (es) {
      if (es[0].isIntersecting) { root.classList.add('is-in'); ro.disconnect(); }
    }, { threshold: .25 });
    ro.observe(root);
  }

  var canvas = root.querySelector('.ws-philo__bg');
  if (!canvas || !window.WebGL2RenderingContext) return;

  /* three 묶음은 철학 지구본과 '왜 웹스랩' 배경이 함께 쓴다 — 한 번만 받는다 */
  var loadThree = window.WSThreeLoad || (window.WSThreeLoad = (function () {
    var p = null;
    return function () {
      return p || (p = new Promise(function (ok, no) {
        if (window.WSPhiloGlobe) return ok(window.WSPhiloGlobe);
        var s = document.createElement('script');
        s.src = '/assets/webslab/philosophy-globe-v2.js?v=20261209-5';
        s.async = true;
        s.onload = function () { window.WSPhiloGlobe ? ok(window.WSPhiloGlobe) : no(); };
        s.onerror = no;
        document.head.appendChild(s);
      }));
    };
  }()));
  var booted = false;
  function boot() {
    if (booted) return;
    booted = true;
    loadThree().then(function (lib) {
      var p = lib.mount(root, canvas);
      if (p && p.catch) p.catch(function () {});
    }).catch(function () { /* WebGL을 못 쓰는 기기 — CSS 빛으로 둔다 */ });
  }
  if ('IntersectionObserver' in window) {
    var bo = new IntersectionObserver(function (es) {
      if (es[0].isIntersecting) { bo.disconnect(); boot(); }
    }, { rootMargin: '600px' });
    bo.observe(root);
  } else boot();
}());
