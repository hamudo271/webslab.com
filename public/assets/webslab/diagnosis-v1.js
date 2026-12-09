/* WEBSLAB_DIAGNOSIS_V1_20261209 — 홈페이지 무료 진단 섹션(홈 /#diagnosis) 화면 동작
   1단계: 주소 알약에 주소를 넣고 → (또는 Enter) → 2단계(회신 연락처·회사명·동의)를 연다.
   전송·검사는 운영 레이어 public/site/ws-forms.js(#dxForm)가 맡는다 — 주소 단계에서 Enter로 제출되면 ws-forms.js가
   'dx:next' 이벤트를 보내 여기서 2단계를 연다. */
(function () {
  'use strict';
  var form = document.getElementById('dxForm');
  if (!form) return;
  form.classList.add('dx-js');

  var url = form.elements.url;
  var reach = form.elements.reach;
  var err = document.getElementById('dxUrlErr');

  // 'yourcompany.co.kr', 'https://www.x.com/path' 모두 받는다 — 점이 있고 공백이 없으면 주소로 본다
  function looksLikeUrl(v) {
    var s = v.trim().replace(/^https?:\/\//i, '');
    return /^[^\s/]+\.[^\s/]{2,}(\/\S*)?$/.test(s);
  }

  function setUrlError(bad) {
    form.classList.toggle('has-url-error', bad);
    url.setAttribute('aria-invalid', bad ? 'true' : 'false');
    if (err) err.hidden = !bad;
  }

  function open() {
    if (!looksLikeUrl(url.value)) {
      setUrlError(true);
      url.focus();
      return;
    }
    setUrlError(false);
    form.classList.add('is-open');
    if (reach) reach.focus({ preventScroll: false });
  }

  form.querySelector('[data-dx-next]').addEventListener('click', open);
  form.addEventListener('dx:next', open);
  url.addEventListener('input', function () {
    if (form.classList.contains('has-url-error') && looksLikeUrl(url.value)) setUrlError(false);
  });

  // 접수 뒤 '다른 주소도 신청하기'
  form.addEventListener('click', function (e) {
    if (!e.target.closest('[data-dx-again]')) return;
    form.reset();
    form.classList.remove('is-open', 'is-done');
    var done = form.querySelector('[data-dx-done]');
    if (done) done.hidden = true;
    url.focus();
  });

  // 이 섹션이 화면에 보이는 동안에는 오른쪽 아래 '무료 진단받기' 버튼을 숨긴다(같은 곳을 가리키므로).
  // 섹션이 홈 맨 위라 첫 화면부터 숨어 있어야 한다 — 관찰자의 첫 알림에만 기대지 않고 위치를 직접 재서 맞춘다
  var fab = document.querySelector('[data-ws-dx-fab]');
  var sec = document.getElementById('diagnosis');
  if (fab && sec) {
    var sync = function () {
      var r = sec.getBoundingClientRect();
      var vh = window.innerHeight || document.documentElement.clientHeight;
      if (!vh || !r.height) return;
      var shown = Math.min(r.bottom, vh) - Math.max(r.top, 0);
      fab.classList.toggle('is-away', shown > Math.min(r.height, vh) * 0.35);
    };
    sync();
    window.addEventListener('load', sync);
    window.addEventListener('pageshow', sync);
    window.addEventListener('resize', sync, { passive: true });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(sync, { threshold: [0, 0.2, 0.35, 0.5, 0.8] }).observe(sec);
    }
  }
}());
