import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { brand } from '@/config/brand';
import crypto from 'node:crypto';
import {
  contentSecurityPolicy,
  extractFaqs,
  FOREIGN_TRACKING_MARKERS,
  inlineScriptHashes,
  normalizeLinks,
  clampDescription,
  normalizePagePath,
  pageImages,
  renderHeadMeta,
  toProductionHtml,
} from './site-html';

const PAGES_DIR = path.join(__dirname, '../site/pages');
const pages = fs
  .readdirSync(PAGES_DIR)
  .filter((f) => f.endsWith('.html'))
  .map((f) => ({ name: f, raw: fs.readFileSync(path.join(PAGES_DIR, f), 'utf8') }));

const produce = (raw: string) =>
  toProductionHtml(raw, { headStart: '<!--head-start-->', headEnd: '<!--head-end-->' });

// 원본 시안에만 있어야 하는 문구·값 — 운영 HTML에 하나라도 남으면 실패
const PREVIEW_LEFTOVERS = [
  'noindex',
  'Private noindex design concept',
  '공식 문의 페이지',
  '비교 시안',
  '미리보기 안내',
  '메일 쓰기 창',
  '비공개 디자인 시안',
  'data-preview-only',
  'ogimage.png',
  'christian-mate',
  'webslab-build',
  'UNWEBS_EXACT_FRONT',
];

describe('리뉴얼 페이지 운영 변환 (src/site/pages 전체)', () => {
  it('동기화된 페이지가 있다', () => {
    expect(pages.length).toBeGreaterThanOrEqual(16);
  });

  it.each(pages)('$name — 시안 흔적·다른 회사 추적 코드가 남지 않는다', ({ raw }) => {
    const html = produce(raw);
    for (const word of [...PREVIEW_LEFTOVERS, ...FOREIGN_TRACKING_MARKERS]) {
      expect(html, word).not.toContain(word);
    }
    expect(html).not.toMatch(/<script type="application\/ld\+json">/);
    expect(html).not.toMatch(/<a\b[^>]*href="https?:\/\/(?:www\.)?webslab\.co\.kr/);
  });

  it.each(pages)('$name — Cloudflare 이메일 난독화를 끈다(본문 전체가 email_off 안)', ({ raw }) => {
    const html = produce(raw);
    const body = html.slice(html.search(/<body\b/i));
    expect(body).toMatch(/^<body\b[^>]*><!--email_off-->/i);
    expect(html.trimEnd()).toMatch(/<!--\/email_off--><\/body>\s*<\/html>$/i);
  });

  it.each(pages)('$name — 속도: 안 쓰는 WP 인라인 스타일이 없고, 외부 스크립트는 defer(폼 연결만 동기)', ({ raw }) => {
    const html = toProductionHtml(raw, { headStart: '<script src="/site/ws-forms.js?v=x"></script>', headEnd: '' });
    expect(html).not.toContain('global-styles-inline-css');
    expect(html).not.toContain('wp-block-library-inline-css');
    expect(html).not.toContain('unpkg.com');
    // jQuery·게시판·시안 문의 스크립트는 운영에서 빠진다(URL 추가는 ws-forms.js, 파일 위젯은 main.js)
    expect(html).not.toMatch(/jquery(?:-migrate)?\.min\.js|wf-board\.js|wf-inquiry\.js|wf-(?:board|inquiry)-js-extra/);
    // 아이콘 폰트는 부분집합(public/site/xeicon-sub.woff2 + ws-site.css) — jsDelivr XEIcon 링크 없음
    expect(html).not.toContain('XEIcon');
    // 한글 폰트는 가변판 사본(public/site) — 정적판(굵기 7종) 링크 없음
    expect(html).not.toContain('pretendard/dist/web/static');
    expect(html).toContain('href="/site/pretendard-v1.3.9-core.css?v=');
    const sync = (html.match(/<script\b[^>]*\bsrc="[^"]+"[^>]*>/g) ?? [])
      .filter((tag) => !/\b(defer|async)\b|type="module"/.test(tag))
      .map((tag) => tag.match(/src="([^"]+)"/)![1]);
    expect(sync).toEqual(['/site/ws-forms.js?v=x']);
  });

  it.each(pages)('$name — 파비콘: 48의 배수 크기(ico·96·192) + 홈 화면 아이콘, 원본 512px PNG 링크 없음', ({ raw }) => {
    const html = produce(raw);
    expect(html).toContain('href="/favicon.ico?v=2"');
    expect(html).toContain('href="/site/favicon-96.png?v=2"');
    expect(html).toContain('href="/site/favicon-192.png?v=2"');
    expect(html).toContain('href="/site/apple-touch-icon.png?v=2"');
    expect(html).toContain('rel="manifest"');
    expect(html).not.toMatch(/<link rel="(?:icon|apple-touch-icon)"[^>]*webslab-icon\.png/);
    // 파일이 실제로 있어야 한다
    for (const f of ['favicon.ico', 'site/favicon-96.png', 'site/favicon-192.png', 'site/favicon-512.png', 'site/apple-touch-icon.png', 'site.webmanifest']) {
      expect(fs.existsSync(path.join(process.cwd(), 'public', f)), f).toBe(true);
    }
  });

  it.each(pages)('$name — 속도: 영상은 autoplay 없이 preload="none"(재생은 ws-media.js가 보일 때만)', ({ raw }) => {
    const videos = produce(raw).match(/<video\b[^>]*>/g) ?? [];
    for (const tag of videos) {
      expect(tag).not.toMatch(/\sautoplay\b/);
      expect(tag).toContain('preload="none"');
    }
  });

  it('무한 애니메이션이 있는 섹션에 data-ws-live가 붙는다(화면 밖에서는 멈춤)', () => {
    const home = produce(pages.find((p) => p.name === 'home.html')!.raw);
    expect(home).toMatch(/<section data-ws-live[^>]*class="ws-numbers/);
    expect(home).toMatch(/<section data-ws-live[^>]*class="ws-process/);
    const careers = produce(pages.find((p) => p.name === 'careers.html')!.raw);
    expect(careers).toMatch(/<section data-ws-live[^>]*class="mx-hero/);
    expect((careers.match(/data-ws-live/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(fs.readFileSync(path.join(__dirname, '../site/layer/ws-site.css'), 'utf8')).toContain('[data-ws-live]:not(.ws-on)');
  });

  it('아이콘 폰트 부분집합이 페이지가 쓰는 xi-* 글리프를 전부 담는다', () => {
    const site = fs.readFileSync(path.join(__dirname, '../site/layer/ws-site.css'), 'utf8');
    expect(site).toContain('font-family:xeicon');
    expect(fs.existsSync(path.join(__dirname, '../../public/site/xeicon-sub.woff2'))).toBe(true);
    const used = new Set<string>();
    for (const { raw } of pages) (raw.match(/\bxi-[a-z0-9-]+/g) ?? []).forEach((cls) => used.add(cls));
    expect(used.size).toBeGreaterThan(10);
    used.forEach((cls) => expect(site, cls).toContain(`.${cls}:before{content:`));
  });

  it.each(pages)('$name — 속도: 로컬 CSS는 동기화 때 만든 묶음(공통 + 페이지) 두 개뿐이다', ({ raw }) => {
    const head = raw.slice(0, raw.indexOf('</head>')).replace(/<noscript>[\s\S]*?<\/noscript>/g, '');
    const local = (head.match(/<link\b[^>]*rel="stylesheet"[^>]*href="\/(?!\/)[^"]+"/g) ?? []).map(
      (tag) => tag.match(/href="([^"]+)"/)![1],
    );
    expect(local.length).toBeLessThanOrEqual(2);
    for (const href of local) {
      expect(href).toMatch(/^\/assets\/bundle\/[0-9a-f]{12}\.css$/);
      expect(fs.existsSync(path.join(__dirname, '../../public', href)), href).toBe(true);
    }
  });

  it.each(pages)('$name — 푸터에 사업자 정보와 약관 링크가 들어간다', ({ raw }) => {
    const html = produce(raw);
    expect(html).toContain(brand.legal.businessNumber);
    expect(html).toContain(brand.address.streetAddress);
    expect(html).toContain('href="/privacy-policy"');
    expect(html).toContain('href="/terms"');
  });

  it.each(pages)('$name — 운영 head 조각이 <meta charset> 뒤와 </head> 앞에 들어간다', ({ raw }) => {
    const html = produce(raw);
    const head = html.slice(0, html.indexOf('</head>'));
    expect(head.indexOf('<!--head-start-->')).toBeGreaterThan(head.search(/<meta charset/i));
    expect(head.trimEnd().endsWith('<!--head-end-->')).toBe(true);
  });

  it('견적 문의 폼은 실제 개인정보 동의 체크를 갖고, 선택 항목은 필수가 아니다', () => {
    for (const name of ['home.html', 'contact.html']) {
      const html = produce(pages.find((p) => p.name === name)!.raw);
      expect(html, name).toContain('name="privacy_agree" value="1" class="ws-agree__input"');
      expect(html, name).toContain('id="cmContactAgreeBtn"');
      const attachment = html.match(/data-field-id="field_attachment"[\s\S]*?<\/fieldset>/)![0];
      expect(attachment).not.toMatch(/\srequired/);
      const company = html.match(/data-field-id="field_company"[\s\S]*?<\/fieldset>/)![0];
      expect(company).toMatch(/\srequired/);
    }
  });

  it('유지보수 신청서에 동의 체크가 들어가고, 완료 안내가 메일 앱 문구가 아니다', () => {
    const html = produce(pages.find((p) => p.name === 'maintenance.html')!.raw);
    const form = html.match(/<form class="mx-form"[\s\S]*?<\/form>/)![0];
    expect(form).toContain('name="privacy_agree"');
    expect(form).toContain('신청이 접수되었어요');
    expect(form).toContain('유지보수 신청하기');
  });

  it('모든 페이지 헤더·모바일 메뉴·푸터에 채용 메뉴가 있다', () => {
    for (const { name, raw } of pages) {
      const html = produce(raw);
      expect(html, name).toContain('<a href="/careers" class="cm-gnb-link">');
      expect(html, name).toContain('<a href="/careers" class="cm-mobile-nav-link">');
      expect(html, name).toContain('<a href="/careers">채용</a>');
    }
  });

  it('채용 지원서는 실제 동의 체크와 수집 안내를 갖고, 문의 리드 이벤트를 쓰지 않는다', () => {
    const html = produce(pages.find((p) => p.name === 'careers.html')!.raw);
    const form = html.match(/<form class="ws-prep__grid cr-form" id="crForm"[\s\S]*?<\/form>/)![0];
    expect(form).toContain('name="privacy_agree" value="1" class="ws-agree__input" required');
    expect(form).toContain('채용 전형 진행과 결과 안내');
    expect(form.match(/name="position"/g)).toHaveLength(4);
    expect(form).toContain('type="file"');
    const forms = fs.readFileSync(path.join(__dirname, '../site/layer/ws-forms.js'), 'utf8');
    const career = forms.slice(forms.indexOf('function submitCareer'), forms.indexOf('/* ---------- 유지보수 신청'));
    expect(career).not.toContain("track(");
    expect(career).toContain('career_apply_submit');
  });

  it('메인 간편문의 모달은 실제 수집·이용 안내를 보여준다', () => {
    const html = produce(pages.find((p) => p.name === 'home.html')!.raw);
    const modal = html.match(/<div class="wf-qi-modal__body">[\s\S]*?<\/div>/)![0];
    expect(modal).toContain('수집 항목');
    expect(modal).toContain('이름, 연락처, 상담 분야');
  });

  it('사이트맵용 본문 사진을 뽑는다 — srcset은 가장 큰 후보, 아이콘·로고·외부 주소 제외, 지연 로드 포함', () => {
    const html = '<header><img src="/assets/hero.webp"></header><main>' +
      '<img srcset="/a-800.webp 800w, /a-1600.webp 1600w" src="/a-1600.webp">' +
      '<img data-src="/b.jpg?v=2"><img src="/site/icon-64.png"><img src="/assets/webslab/webslab-logo.png">' +
      '<img src="https://other.kr/c.png"><img src="/d.svg"><img src="/a-1600.webp"></main>';
    expect(pageImages(html)).toEqual(['/a-1600.webp', '/b.jpg']);
    const home = pageImages(pages.find((p) => p.name === 'home.html')!.raw);
    expect(home.length).toBeGreaterThan(2);
  });

  it('FAQ 페이지 문답을 그대로 추출한다 (FAQPage JSON-LD 소스)', () => {
    const faqs = extractFaqs(pages.find((p) => p.name === 'faq.html')!.raw);
    expect(faqs.length).toBeGreaterThanOrEqual(5);
    expect(faqs[0].question).toBe('홈페이지 제작 비용은 어떻게 산정되나요?');
    expect(faqs[0].answer).toMatch(/^프로젝트 규모와 페이지 수/);
    expect(faqs[0].answer).not.toContain('<');
  });
});

describe('링크 정리', () => {
  it('페이지 경로 끝 슬래시만 지운다', () => {
    expect(normalizePagePath('/about/')).toBe('/about');
    expect(normalizePagePath('/maintenance/pricing/')).toBe('/maintenance/pricing');
    expect(normalizePagePath('/contact/?from=home#inquiry')).toBe('/contact?from=home#inquiry');
    expect(normalizePagePath('/service/#process')).toBe('/service#process');
    expect(normalizePagePath('/')).toBe('/');
    expect(normalizePagePath('/assets/webslab/files/a.pdf')).toBe('/assets/webslab/files/a.pdf');
  });

  it('라이브 사이트로 새 창 이동하던 절대 링크를 같은 창 상대 경로로 바꾼다', () => {
    const out = normalizeLinks(
      '<a href="https://webslab.co.kr/column/hospital-website" target="_blank" rel="noopener">x</a>' +
        '<a href="https://blueoceanguardians.org/" target="_blank" rel="noopener">y</a>',
    );
    expect(out).toContain('<a href="/column/hospital-website">x</a>');
    expect(out).toContain('href="https://blueoceanguardians.org/" target="_blank"');
  });

  it('스크립트 안의 문자열은 건드리지 않는다', () => {
    const src = '<script>var a = \'<a href="/about/">\';</script>';
    expect(normalizeLinks(src)).toBe(src);
  });
});

describe('운영 head 메타', () => {
  const base = {
    path: '/about',
    canonical: 'https://webslab.co.kr/about',
    title: '회사소개 | 웹스랩',
    description: '설명 "따옴표" <태그>',
    ogImage: 'https://webslab.co.kr/og/default.png',
    siteName: '웹스랩',
    locale: 'ko_KR',
    verification: { google: 'g-code', naver: 'n-code' },
    rssUrl: 'https://webslab.co.kr/rss.xml',
    jsonLd: [{ '@type': 'Thing', name: '</script><b>' }],
  };

  it('canonical·OG·소유확인·JSON-LD를 만든다 (값은 이스케이프)', () => {
    const head = renderHeadMeta(base);
    expect(head).toContain('<link rel="canonical" href="https://webslab.co.kr/about">');
    expect(head).toContain('content="설명 &quot;따옴표&quot; &lt;태그&gt;"');
    expect(head).toContain('<meta name="naver-site-verification" content="n-code">');
    expect(head).toContain('<meta name="google-site-verification" content="g-code">');
    expect(head).toContain('index, follow');
    expect(head).not.toContain('</script><b>');
  });

  it('설명은 155자 안쪽으로 — 문장 끝에서 자르고, 짧은 설명은 그대로 둔다', () => {
    expect(clampDescription('짧은 설명입니다.')).toBe('짧은 설명입니다.');
    const long = '첫 문장은 충분히 길게 이어지는 소개 문장입니다. '.repeat(3) + '마지막 문장은 잘려야 합니다. '.repeat(5);
    const out = clampDescription(long);
    expect(out.length).toBeLessThanOrEqual(155);
    expect(out.endsWith('다.')).toBe(true);
    expect(clampDescription('가'.repeat(200)).endsWith('…')).toBe(true);
    expect(renderHeadMeta({ ...base, description: long })).not.toContain(long);
  });

  it('404는 noindex', () => {
    expect(renderHeadMeta({ ...base, noindex: true })).toContain('content="noindex, follow"');
  });
});

describe('무료 진단 칸(홈 맨 위)', () => {
  it('신청 폼은 홈에만 있고, 떠 있는 버튼은 어느 페이지에도 없다(2026-12-09 사용자 지시로 뺌)', () => {
    for (const { name, raw } of pages) {
      const html = produce(raw);
      expect(html, name).not.toContain('ws-dx-fab');
      expect(html.includes('id="dxForm"'), name).toBe(name === 'home.html');
    }
    const home = produce(pages.find((p) => p.name === 'home.html')!.raw);
    expect(home).toContain('<section class="ws-dx" id="diagnosis"');
    // 홈 맨 위(히어로 앞)에 둔다 — 2026-12-09 사용자 지시
    expect(home.indexOf('<section class="ws-dx"')).toBeLessThan(home.indexOf('<section class="ws-hero"'));
    expect(home).toContain('name="privacy_agree" value="1" class="ws-agree__input" required');
  });

  it('무료 진단 칸은 자동 점검을 한다고 쓰지 않는다(사람이 직접 보고 1영업일 안에 회신)', () => {
    const raw = pages.find((p) => p.name === 'home.html')!.raw;
    const start = raw.indexOf('<section class="ws-dx"');
    const section = raw.slice(start, raw.indexOf('</section>', start)).replace(/<!--[\s\S]*?-->/g, '');
    expect(section).toContain('1영업일 안에');
    expect(section).not.toMatch(/자동 (점검|진단|분석)|AI 답변|실시간 점검/);
  });
});

describe('첫 화면 나타나기 연출(2026-12-15)', () => {
  it('연출이 있는 페이지에는 첫 화면 즉시 표시 스크립트가 본문 끝에 한 번만 들어간다', () => {
    for (const { name, raw } of pages) {
      if (!/\bdata-animate=|class="cm-tit-box/.test(raw)) continue;
      const html = produce(raw);
      expect(html.split('id="ws-first-view"').length - 1, name).toBe(1);
      expect(html.indexOf('id="ws-first-view"'), name).toBeGreaterThan(html.lastIndexOf('<main'));
    }
  });
});

// 구조 정리(2026-12-21) — 시안이 만들어진 도구(워드프레스 테마)의 흔적이 운영 HTML·내보내는 파일에 남지 않아야 한다.
// 정리는 동기화(scripts/sync-renewal.mjs)가 하고, 여기서는 결과만 검사한다.
describe('구조: 시안 도구의 흔적이 없다', () => {
  const TRACE =
    /unwebs|wp-content|wp-includes|wp-admin|wp-json|admin-ajax|wp-theme|wp-singular|wp-block|wp--preset|page-id-\d|page-template|\?ver=\d|-js-extra|(?<![A-Za-z0-9_])uw[-_A-Z]|(?<![A-Za-z0-9])UW_/i;

  it.each(pages)('$name — 경로·클래스·스크립트 id·이름 머리글자', ({ raw }) => {
    const html = produce(raw);
    const hit = html.match(TRACE);
    expect(hit && html.slice(Math.max(0, hit.index! - 60), hit.index! + 60)).toBeNull();
  });

  it.each(pages)('$name — 로컬 스크립트는 묶음 둘 이하(공통 + 페이지), 속성 핸들러(on…="") 없음', ({ raw }) => {
    const html = produce(raw);
    const local = [...html.matchAll(/<script\b[^>]*\bsrc="(\/[^"]+)"/g)].map((m) => m[1]);
    expect(local.length).toBeGreaterThan(0);
    expect(local.length).toBeLessThanOrEqual(2);
    for (const src of local) {
      expect(src).toMatch(/^\/assets\/bundle\/[0-9a-f]{12}\.js$/);
      expect(fs.existsSync(path.join(process.cwd(), 'public', src)), src).toBe(true);
    }
    // 속성에 적은 스크립트는 CSP(script-src)가 막는다 — 스크립트·스타일 블록 밖에 on…=""가 없어야 한다
    const markup = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');
    expect(markup.match(/<[a-z][^>]*\son[a-z]+\s*=/i)).toBeNull();
    expect(markup).not.toMatch(/href\s*=\s*["']?\s*javascript:/i);
  });

  it('내보내는 폴더에 시안 도구의 폴더·파일 이름이 없다', () => {
    const pub = path.join(process.cwd(), 'public');
    expect(fs.existsSync(path.join(pub, 'wp-content'))).toBe(false);
    expect(fs.existsSync(path.join(pub, 'wp-includes'))).toBe(false);
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
    const files = walk(path.join(pub, 'assets')).concat(walk(path.join(pub, 'site')));
    expect(files.filter((f) => /unwebs|(?<![A-Za-z0-9])uw[-_]|wp-/i.test(path.relative(pub, f)))).toEqual([]);
    // 묶음·운영 레이어(글자 파일) 안에도 없다. three 묶음은 남의 라이브러리라 뺀다.
    for (const f of files.filter((x) => /\.(css|js|svg)$/.test(x) && !/philosophy-globe/.test(x))) {
      const hit = fs.readFileSync(f, 'utf8').match(/unwebs|wp-content|wp-includes|wp-admin|admin-ajax|wordpress/i);
      expect(hit && `${path.relative(pub, f)}: ${hit[0]}`).toBeNull();
    }
  });
});

describe('페이지 제목(h1)', () => {
  it('페이지마다 h1은 하나이고, 화면에서 숨기지 않는다(blind 금지)', () => {
    for (const p of pages) {
      const html = produce(p.raw);
      const h1 = [...html.matchAll(/<h1\b([^>]*)>([\s\S]*?)<\/h1>/g)];
      expect(h1, p.name).toHaveLength(1);
      expect(h1[0][1], p.name).not.toMatch(/\b(?:blind|sr-only|hidden)\b|display:\s*none/);
      expect(h1[0][2].replace(/<[^>]+>/g, '').trim().length, p.name).toBeGreaterThan(1);
    }
  });

  it("주요 페이지의 h1에 '홈페이지'와 '웹사이트'가 함께 있다", () => {
    for (const name of ['home.html', 'service.html', 'portfolio.html', 'contact.html']) {
      const html = produce(pages.find((p) => p.name === name)!.raw);
      const text = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)![1].replace(/<[^>]+>/g, '');
      expect(text, name).toContain('홈페이지');
      expect(text, name).toContain('웹사이트');
    }
  });
});

describe('견적 폼의 선택 칸', () => {
  it('기존 홈페이지·참고 사이트·마감·첨부는 필수 표시와 required가 없다', () => {
    const html = produce(pages.find((p) => p.name === 'contact.html')!.raw);
    for (const id of ['field_current_site', 'field_ref_urls', 'field_deadline', 'field_attachment']) {
      const block = html.match(new RegExp(`<fieldset class="wf-inquiry-field\\b[^"]*"[^>]*data-field-id="${id}"[\\s\\S]*?</fieldset>`))?.[0];
      expect(block, id).toBeTruthy();
      expect(block, id).not.toContain('wf-inquiry-field--required');
      expect(block, id).not.toMatch(/\srequired(?:="")?(?=[\s>])/);
    }
    // 필수 칸은 그대로
    expect(html).toMatch(/<fieldset class="wf-inquiry-field\b[^"]*wf-inquiry-field--required[^"]*"[^>]*data-field-id="field_company"/);
  });
});

describe('CSP script-src', () => {
  const sha = (code: string) => `'sha256-${crypto.createHash('sha256').update(code, 'utf8').digest('base64')}'`;
  const doc =
    '<head><script>var a=1;</script><script type="application/ld+json">{"a":1}</script>' +
    '<script type="speculationrules">{"prefetch":[]}</script><script src="/x.js" defer></script></head><body><script id="k">go()</script></body>';

  it('인라인 스크립트와 speculationrules를 해시한다(JSON-LD·외부 파일 제외)', () => {
    expect(inlineScriptHashes(doc)).toEqual([sha('var a=1;'), sha('{"prefetch":[]}'), sha('go()')]);
  });

  it('해시 + 허용 주소만, unsafe-inline 없이. 기존 지시어(frame-ancestors 등)도 함께 낸다', () => {
    const csp = contentSecurityPolicy(doc, ['https://cdn.example']);
    expect(csp).toContain(`script-src 'self' 'inline-speculation-rules' ${sha('var a=1;')} ${sha('{"prefetch":[]}')} ${sha('go()')} https://cdn.example`);
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("object-src 'none'");
  });

  it('허용 목록을 주면 그 안의 해시만 낸다(본문에 끼어든 스크립트 제외)', () => {
    const csp = contentSecurityPolicy(doc, [], false, new Set([sha('var a=1;')]));
    expect(csp).toContain(sha('var a=1;'));
    expect(csp).not.toContain(sha('go()'));
  });

  it('태그 관리자를 쓸 때만 unsafe-inline(해시 없음)', () => {
    const csp = contentSecurityPolicy(doc, [], true);
    expect(csp).toContain("'unsafe-inline'");
    expect(csp).not.toContain('sha256-');
  });

  it.each(pages)('$name — 인라인 스크립트가 모두 해시에 들어간다', ({ raw }) => {
    const html = toProductionHtml(raw, { headStart: '<script>window.x=1</script>', headEnd: '' });
    const csp = contentSecurityPolicy(html, []);
    for (const m of html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*\btype="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/g)) {
      expect(csp).toContain(sha(m[1]));
    }
  });
});

