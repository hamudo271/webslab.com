/* WEBSLAB_DIAGNOSIS_V1_20261208 — 홈페이지 무료 진단(/diagnosis) 화면 동작
   1단계: 주소 알약에 주소를 넣고 → (또는 Enter) → 2단계(회신 연락처·회사명·동의)를 연다.
   전송·검사는 운영 레이어 public/site/ws-forms.js(#dxForm)가 맡는다 — 주소 단계에서 Enter로 제출되면 ws-forms.js가
   'dx:next' 이벤트를 보내 여기서 2단계를 연다. 맨 아래 '무료 진단 신청하기'는 위 입력칸으로 올려 준다. */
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

  // 맨 아래 버튼 — 위 입력칸으로 올라가 바로 입력할 수 있게
  var top = document.querySelector('[data-dx-top]');
  if (top) {
    top.addEventListener('click', function (e) {
      e.preventDefault();
      var hero = document.getElementById('apply');
      if (hero) hero.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.setTimeout(function () { (form.classList.contains('is-open') ? reach : url).focus({ preventScroll: true }); }, 450);
    });
  }
}());
