/* WEBSLAB_SECTIONS_V1_20261102
   제작사례 레일 이전/다음, 검증 지표 카운트업, 하단 AI 위젯 안내문 폭 맞춤. */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── 제작사례 레일 ──
  var rail = document.querySelector('.ws-cases__rail');
  if (rail) {
    var btns = document.querySelectorAll('.ws-cases__btn');

    function step() {
      var card = rail.querySelector('.ws-case');
      return card ? card.getBoundingClientRect().width + 20 : rail.clientWidth * 0.8;
    }

    function syncButtons() {
      var max = rail.scrollWidth - rail.clientWidth - 2;
      btns.forEach(function (b) {
        var dir = Number(b.getAttribute('data-dir'));
        b.disabled = dir < 0 ? rail.scrollLeft <= 2 : rail.scrollLeft >= max;
      });
    }

    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        rail.scrollBy({ left: step() * Number(b.getAttribute('data-dir')), behavior: reduceMotion ? 'auto' : 'smooth' });
      });
    });
    rail.addEventListener('scroll', syncButtons, { passive: true });
    window.addEventListener('resize', syncButtons);
    syncButtons();
  }

  // ── 검증 지표 카운트업 — 화면에 들어올 때 한 번 ──
  var numbers = document.querySelector('.ws-numbers');
  if (numbers && !reduceMotion && 'IntersectionObserver' in window) {
    var counters = numbers.querySelectorAll('.ws-number__count');
    var run = function () {
      numbers.classList.add('is-in');
      counters.forEach(function (el) {
        var target = parseFloat(el.getAttribute('data-count'));
        var decimals = parseInt(el.getAttribute('data-decimals') || '0', 10);
        var start = null;
        var dur = 1400;
        function tick(ts) {
          if (start === null) start = ts;
          var t = Math.min(1, (ts - start) / dur);
          var eased = 1 - Math.pow(1 - t, 4); // 지수형 ease-out
          el.textContent = (target * eased).toFixed(decimals);
          if (t < 1) requestAnimationFrame(tick);
          else el.textContent = target.toFixed(decimals);
        }
        requestAnimationFrame(tick);
      });
    };
    var io = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      run();
    }, { threshold: 0.4 });
    io.observe(numbers.querySelector('.ws-numbers__grid') || numbers);
  }

  // ── 하단 AI 위젯 — 입력칸이 좁으면 안내문을 짧게 ──
  var field = document.querySelector('.wsai-v8__field');
  if (field && 'ResizeObserver' in window) {
    var full = field.getAttribute('placeholder') || '';
    var short = '무엇이든 물어보세요';
    new ResizeObserver(function (entries) {
      var w = entries[0].contentRect.width;
      field.setAttribute('placeholder', w < 170 ? short : full);
    }).observe(field);
  }
})();

/* v1.3 — 검증 지표: 링 게이지 채우기 + three.js 배경 길잡이 */
(function () {
  'use strict';

  var numbers = document.querySelector('.ws-numbers');
  if (!numbers) return;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 링 — .is-in 이 붙는 순간(카운트업 시작) 값만큼 채운다. 움직임 최소화면 즉시.
  function fillRings() {
    numbers.querySelectorAll('.ws-number').forEach(function (tile) {
      var ring = tile.querySelector('.ws-ring__fill');
      if (ring) ring.style.setProperty('--pct', (parseFloat(tile.getAttribute('data-pct')) || 0) / 100);
    });
  }
  if (reduceMotion || numbers.classList.contains('is-in')) {
    fillRings();
  } else {
    new MutationObserver(function (m, obs) {
      if (numbers.classList.contains('is-in')) { fillRings(); obs.disconnect(); }
    }).observe(numbers, { attributes: true, attributeFilter: ['class'] });
  }

  // 배경 — three.js 점 파도 + 별자리(2026-12-09 사용자가 준 데모. 소스 scripts/numbers-bg.src.mjs).
  // 묶음은 섹션이 가까워졌을 때만 받는다. WebGL이 없으면 CSS 배경만 남는다.
  var panel = numbers.querySelector('.ws-numbers__inner');
  if (!panel || !window.WebGLRenderingContext || !('IntersectionObserver' in window)) return;
  /* three 묶음은 철학 지구본과 '왜 웹스랩' 배경이 함께 쓴다 — 한 번만 받는다 */
  var loadThree = window.WSThreeLoad || (window.WSThreeLoad = (function () {
    var p = null;
    return function () {
      return p || (p = new Promise(function (ok, no) {
        if (window.WSPhiloGlobe) return ok(window.WSPhiloGlobe);
        var s = document.createElement('script');
        s.src = '/assets/webslab/philosophy-globe-v2.js?v=20261209-8';
        s.async = true;
        s.onload = function () { window.WSPhiloGlobe ? ok(window.WSPhiloGlobe) : no(); };
        s.onerror = no;
        document.head.appendChild(s);
      }));
    };
  }()));
  var bo = new IntersectionObserver(function (es) {
    if (!es[0].isIntersecting) return;
    bo.disconnect();
    loadThree().then(function (lib) { lib.createWebsBackground(panel); }).catch(function () {});
  }, { rootMargin: '600px' });
  bo.observe(panel);
})();
