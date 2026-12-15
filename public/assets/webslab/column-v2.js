/* WEBSLAB_COLUMN_V2_20261210 — 전문 칼럼 목록: 분류 알약 · 검색 · 더 보기
   - 전체 보기(검색어 없음): 위 '상황별 추천 가이드'·'최근 올라온 글' 판을 보이고, 목록에서는 그 3편(data-feat)을 접는다.
   - 분류·검색 중: 위 판을 접고 목록에 모든 맞는 글을 넣는다.
   - 한 번에 12줄, '더 보기'로 12줄씩 더. 주소 #분류이름 으로 들어오면 그 분류를 연다(칼럼 본문의 분류 링크).
   글 링크는 모두 HTML에 있어 검색 로봇·스크립트 없는 환경에서도 전부 읽힌다(접기는 화면 표시만). */
(function () {
  'use strict';
  var root = document.querySelector('.ws-col');
  if (!root) return;
  var list = root.querySelector('.col-list');
  if (!list) return;
  var PAGE = 12;
  var tabs = Array.prototype.slice.call(root.querySelectorAll('.col-tabs button'));
  var rows = Array.prototype.slice.call(list.querySelectorAll('.col-row'));
  var feat = root.querySelector('.col-feat');
  var guides = root.querySelector('.col-guides');
  var input = root.querySelector('.col-search input');
  var countB = root.querySelector('.col-count b');
  var countLabel = root.querySelector('.col-count__label');
  var empty = root.querySelector('.col-empty');
  var more = root.querySelector('.col-loadmore');
  var moreBtn = more && more.querySelector('button');
  var moreSmall = moreBtn && moreBtn.querySelector('small');
  var reset = root.querySelector('.col-reset');

  var norm = function (s) { return (s || '').toLowerCase().replace(/\s+/g, ''); };
  var texts = rows.map(function (r) { return norm(r.textContent); });
  var state = { cat: 'all', q: '', limit: PAGE };

  function render() {
    var browsing = state.cat === 'all' && !state.q;
    var q = norm(state.q);
    var match = [];
    rows.forEach(function (r, i) {
      var on = (state.cat === 'all' || r.getAttribute('data-cat') === state.cat) && (!q || texts[i].indexOf(q) > -1);
      if (on && browsing && r.hasAttribute('data-feat')) on = false;
      r.hidden = !on;
      if (on) match.push(r);
    });
    match.forEach(function (r, i) { r.classList.toggle('is-folded', i >= state.limit); });
    list.classList.add('is-live');

    if (feat) feat.hidden = !browsing;
    if (guides) guides.hidden = !browsing;
    tabs.forEach(function (t) { t.setAttribute('aria-pressed', t.getAttribute('data-cat') === state.cat ? 'true' : 'false'); });

    // 개수: 전체 보기는 전체 글 수, 그 밖에는 맞는 글 수
    countB.textContent = String(browsing ? rows.length : match.length);
    if (countLabel) countLabel.textContent = state.q ? '검색 결과' : state.cat === 'all' ? '전체 글' : state.cat;

    if (empty) empty.hidden = match.length > 0;
    var left = match.length - state.limit;
    if (more) {
      more.hidden = left <= 0;
      if (moreSmall) moreSmall.textContent = left > 0 ? '남은 ' + left + '편' : '';
    }
  }

  function setCat(cat, push) {
    state.cat = cat;
    state.limit = PAGE;
    render();
    if (push) history.replaceState(null, '', cat === 'all' ? location.pathname + location.search : '#' + encodeURIComponent(cat));
  }

  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      setCat(t.getAttribute('data-cat'), true);
      // 좁은 화면: 누른 알약이 가려지지 않게 가운데로
      if (t.scrollIntoView && window.matchMedia('(max-width: 768px)').matches) t.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    });
  });

  if (input) {
    var timer;
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { state.q = input.value.trim(); state.limit = PAGE; render(); }, 120);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && input.value) { input.value = ''; state.q = ''; state.limit = PAGE; render(); }
      if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
    });
  }

  if (moreBtn) {
    moreBtn.addEventListener('click', function () {
      var firstNew = state.limit;
      state.limit += PAGE;
      render();
      // 새로 펼친 첫 글로 초점을 옮긴다(키보드 사용자가 처음부터 다시 내려오지 않게)
      var shown = rows.filter(function (r) { return !r.hidden; });
      var target = shown[firstNew] && shown[firstNew].querySelector('a');
      if (target) target.focus({ preventScroll: true });
    });
  }

  if (reset) {
    reset.addEventListener('click', function () {
      if (input) input.value = '';
      state.q = '';
      setCat('all', true);
      if (input) input.focus();
    });
  }

  var start = decodeURIComponent(location.hash.slice(1));
  var known = tabs.some(function (t) { return t.getAttribute('data-cat') === start; });
  setCat(known ? start : 'all', false);
  // 분류 주소로 들어오면 목록이 보이게 내려 준다(위의 최근 글 판은 접혔다)
  if (known) {
    var bar = root.querySelector('.col-bar');
    if (bar) window.scrollTo(0, bar.getBoundingClientRect().top + window.scrollY - 96);
  }
}());
