#!/usr/bin/env node
// 리뉴얼본(정적 HTML 작업 폴더) → 레포 동기화.
//
//   node scripts/sync-renewal.mjs [작업폴더]   (기본: ./웹스랩 리뉴얼본)
//
// - 페이지: <폴더>/**/index.html → src/site/pages/<이름>.html
//   ('/' → home, '/about' → about, '/portfolio/roland-korea' → portfolio--roland-korea)
//   서빙 시 src/lib/site-html.ts가 운영용으로 변환한다(검색 차단 해제, 분석·인증 태그, 폼 연결 등).
// - 에셋: assets/ → public/assets, 시안 틀의 자산(THEME_SRC) → public/assets/base (기존 것은 지우고 새로 복사)
// - 작업용 폴더(_backup, .impeccable, .claude)와 미리보기 전용 파일(robots.txt, _headers)은 제외
// - 어느 페이지·CSS·JS도 참조하지 않는 에셋과 EXCLUDE 목록은 public에 남기지 않는다(URL로도 노출 X)
// - 구조 정리(2026-12-21): 시안이 만들어진 도구의 흔적을 운영 사본에 남기지 않는다 — 자산 경로, body 클래스,
//   스크립트 id·설정 조각, 이름 머리글자(neutral 함수). 원본 폴더는 그대로 두고 사본에서만 바꾼다.
// - CSS·JS는 묶어서 압축한다(주석이 빠지고 요청 수가 준다). 묶음에 들어간 개별 파일은 public에 남기지 않는다.
import fs from 'node:fs';
import { transform } from 'lightningcss';
import { transformSync } from 'esbuild';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(decodeURIComponent(new URL(import.meta.url).pathname)), '..');
const SRC = path.resolve(ROOT, process.argv[2] ?? '웹스랩 리뉴얼본');
const PAGES_OUT = path.join(ROOT, 'src/site/pages');
// 원본 폴더 안에서 페이지가 아닌 폴더(페이지 탐색에서 건너뛴다)
const SOURCE_ASSET_DIRS = ['assets', 'wp-content', 'wp-includes'];
// public 아래에 실제로 내보내는 곳은 assets 하나뿐이다
const ASSET_DIRS = ['assets'];
const SKIP = new Set(['_backup', '.impeccable', '.claude', 'node_modules', '.DS_Store']);
// 시안 틀의 자산 — 원본 폴더 안 위치와 운영 주소. 운영 HTML·CSS·JS에는 BASE_URL만 나온다.
const THEME_SRC = 'wp-content/themes/Unwebs/assets';
const THEME_URL = `/${THEME_SRC}/`;
const BASE_DIR = 'assets/base';
const BASE_URL = `/${BASE_DIR}/`;
// 시안 원본에 딸려 온 다른 회사 자료(제작사례 이미지) — 웹스랩 작업물이 아니라 공개하지 않는다.
// 페이지 쪽 참조는 src/lib/site-html.ts가 걷어낸다. (wp-content/uploads·wp-includes는 아예 복사하지 않는다)
const EXCLUDE = [`${BASE_DIR}/images/main/projects`];

/** 운영 사본에 남기지 않을 이름 바꾸기 — 자산 경로와 시안 틀의 이름 머리글자(클래스·id·변수·폼 칸 이름).
 *  사람이 쓴 원본(HTML·CSS·JS)에만 적용한다. 이미 압축된 묶음에 쓰면 줄인 변수 이름과 겹칠 수 있다. */
function neutral(text) {
  return text
    .split(THEME_URL).join(BASE_URL)
    .replace(/(?<![A-Za-z0-9_])uw(?=[-_A-Z])/g, 'wf')
    .replace(/(?<![A-Za-z0-9])UW_/g, 'WF_');
}
const neutralName = (name) => neutral(name).replace(/unwebs/gi, 'base');

if (!fs.existsSync(path.join(SRC, 'index.html'))) {
  console.error(`[sync] ${SRC} 에 index.html이 없습니다.`);
  process.exit(1);
}

function pageFiles(dir, rel = '') {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(ent.name) || SOURCE_ASSET_DIRS.includes(ent.name)) continue;
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...pageFiles(abs, rel ? `${rel}/${ent.name}` : ent.name));
    else if (ent.name === 'index.html') out.push({ abs, route: `/${rel}` });
  }
  return out;
}

const pageName = (route) => (route === '/' ? 'home' : route.slice(1).replaceAll('/', '--'));

fs.rmSync(PAGES_OUT, { recursive: true, force: true });
fs.mkdirSync(PAGES_OUT, { recursive: true });
const pages = pageFiles(SRC).sort((a, b) => a.route.localeCompare(b.route));
for (const p of pages) {
  fs.copyFileSync(p.abs, path.join(PAGES_OUT, `${pageName(p.route)}.html`));
}
console.log(`[sync] 페이지 ${pages.length}개 → src/site/pages`);
for (const p of pages) console.log(`        ${p.route.padEnd(32)} ${pageName(p.route)}.html`);

// 페이지 수정일 — 사이트맵 lastmod · WebPage dateModified의 소스(src/site/page-dates.json).
// 본문(<main>)의 글자와 이미지 주소로 지문을 떠서 지난 동기화와 달라졌을 때만 오늘 날짜로 올린다.
// 스타일·스크립트·CSS 묶음 해시만 바뀐 날은 그대로 — 검색엔진은 lastmod가 늘 정확할 때만 믿어 준다.
const DATES_FILE = path.join(ROOT, 'src/site/page-dates.json');
function contentFingerprint(html) {
  const m = html.match(/<main\b[\s\S]*?<\/main>/i);
  const body = (m ? m[0] : html)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, '');
  const images = [...body.matchAll(/<(?:img|source)\b[^>]*?\b(?:data-)?src(?:set)?="([^"]+)"/gi)].map((x) => x[1].split(/[?\s]/)[0]);
  const text = body.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  return crypto.createHash('md5').update(text + '\n' + images.join('\n')).digest('hex').slice(0, 16);
}
{
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date()); // YYYY-MM-DD (KST)
  const prev = fs.existsSync(DATES_FILE) ? JSON.parse(fs.readFileSync(DATES_FILE, 'utf8')) : {};
  const next = {};
  const changed = [];
  for (const p of pages) {
    const hash = contentFingerprint(fs.readFileSync(p.abs, 'utf8'));
    const old = prev[p.route];
    next[p.route] = old && old.hash === hash ? old : { hash, modified: today };
    if (!old || old.hash !== hash) changed.push(p.route);
  }
  fs.writeFileSync(DATES_FILE, JSON.stringify(next, null, 2) + '\n');
  console.log(`[sync] 본문이 바뀐 페이지 ${changed.length}개${changed.length ? ` (${changed.join(', ')}) → 수정일 ${today}` : ''}`);
}

const copyFilter = { recursive: true, filter: (src) => !SKIP.has(path.basename(src)) };
fs.rmSync(path.join(ROOT, 'public/assets'), { recursive: true, force: true });
fs.cpSync(path.join(SRC, 'assets'), path.join(ROOT, 'public/assets'), copyFilter);
if (fs.existsSync(path.join(ROOT, 'public', BASE_DIR))) throw new Error(`[sync] 원본 assets/ 안에 ${BASE_DIR}가 이미 있습니다.`);
fs.cpSync(path.join(SRC, THEME_SRC), path.join(ROOT, 'public', BASE_DIR), copyFilter);
// 예전 위치(시안 도구의 폴더 이름 그대로 내보내던 곳)는 지운다
for (const old of ['wp-content', 'wp-includes']) fs.rmSync(path.join(ROOT, 'public', old), { recursive: true, force: true });
for (const rel of EXCLUDE) fs.rmSync(path.join(ROOT, 'public', rel), { recursive: true, force: true });

// CSS 묶기 — 페이지마다 head의 로컬 스타일시트(테마 + 리뉴얼 레이어 20~30개)를 순서대로 하나로 합친다.
// 파일마다 따로 요청해 첫 화면을 막던 것(Lighthouse 렌더 차단 8초+)을 요청 하나로. 파일 이름은 내용 해시라
// 내용이 바뀌면 자동으로 새로 받는다(정적 파일은 30일 캐시). CSS 안의 상대 url()은 원래 파일 기준 절대 경로로 바꾼다.
// 원본 작업 폴더는 건드리지 않고, 복사본(src/site/pages)의 link만 바꾼다.
const BUNDLE_DIR = path.join(ROOT, 'public/assets/bundle');
fs.mkdirSync(BUNDLE_DIR, { recursive: true });
const LOCAL_CSS = /<link\b(?=[^>]*\brel=["']stylesheet["'])(?![^>]*\bmedia=["']print["'])[^>]*\bhref=["'](\/(?!\/)[^"']+\.css(?:\?[^"']*)?)["'][^>]*>\s*/g;
const DROP_CSS = /^\/wp-includes\//;
/** 묶음에 들어가 public에 따로 남기지 않을 원본(운영 주소 기준) */
const bundledSources = new Set();
function absolutizeCss(css, cssPath) {
  const dir = path.posix.dirname(cssPath);
  return css
    .replace(/@charset[^;]+;/gi, '')
    .replace(/url\(\s*(['"]?)(?!data:|https?:|\/|#)([^'")]+)\1\s*\)/g, (_m, q, rel) => `url(${q}${path.posix.normalize(path.posix.join(dir, rel))}${q})`);
}
// 모든 페이지가 같은 순서로 앞에 두는 테마 CSS는 '공통 묶음' 하나로(한 번 받으면 다른 페이지에서 캐시),
// 그 뒤의 페이지별 CSS는 '페이지 묶음'으로. 순서는 원래 link 순서 그대로다.
const sheets = fs.readdirSync(PAGES_OUT).flatMap((file) => {
  const abs = path.join(PAGES_OUT, file);
  const page = fs.readFileSync(abs, 'utf8');
  const headEnd = page.indexOf('</head>');
  if (headEnd < 0) return [];
  const head = page.slice(0, headEnd);
  // <noscript> 안의 링크는 대체용이라 그대로 둔다
  const noscript = [...head.matchAll(/<noscript>[\s\S]*?<\/noscript>/g)].map((m) => [m.index, m.index + m[0].length]);
  const all = [...head.matchAll(LOCAL_CSS)].filter((m) => !noscript.some(([a, b]) => m.index >= a && m.index < b));
  // 블록 편집기용 CSS(/wp-includes/…)는 페이지가 그 클래스를 하나도 쓰지 않는다 — 묶음에 넣지 않고 link만 지운다
  const links = all.filter((m) => !DROP_CSS.test(m[1]));
  const dropped = all.filter((m) => DROP_CSS.test(m[1]));
  return links.length ? [{ file, abs, page, headEnd, head, links, dropped, hrefs: links.map((m) => m[1].split('?')[0]) }] : [];
});
let common = sheets.length ? sheets[0].hrefs.length : 0;
for (const sh of sheets) {
  let i = 0;
  while (i < common && i < sh.hrefs.length && sh.hrefs[i] === sheets[0].hrefs[i]) i++;
  common = i;
}
let bundles = 0;
function bundle(hrefs, label) {
  const css = hrefs
    .map((href) => {
      const src = path.join(SRC, href);
      if (!fs.existsSync(src)) throw new Error(`[sync] ${label}: CSS 원본이 없습니다 ${href}`);
      bundledSources.add(neutral(href));
      return absolutizeCss(fs.readFileSync(src, 'utf8'), href);
    })
    .join('\n');
  const min = minifyCss(neutral(css), label);
  const name = `${crypto.createHash('md5').update(min).digest('hex').slice(0, 12)}.css`;
  const out = path.join(BUNDLE_DIR, name);
  if (!fs.existsSync(out)) { fs.writeFileSync(out, min); bundles++; }
  return `<link rel="stylesheet" href="/assets/bundle/${name}">\n`;
}
// 묶음은 lightningcss로 압축한다(주석·공백 제거, 값 단축 — gzip 뒤에도 20% 안팎 작아진다).
// 시안 CSS에 섞인 옛 문법은 errorRecovery로 넘기고, 그래도 실패하면 원문을 그대로 쓴다.
function minifyCss(css, label) {
  try {
    const { code, warnings } = transform({ filename: `${label}.css`, code: Buffer.from(css), minify: true, errorRecovery: true });
    if (warnings.length) console.warn(`[sync] ${label}: CSS 경고 ${warnings.length}개 (첫 번째: ${warnings[0].message})`);
    return code.toString();
  } catch (e) {
    console.warn(`[sync] ${label}: CSS 압축 실패, 원문 사용 — ${e.message}`);
    return css;
  }
}
const coreTag = common > 1 ? bundle(sheets[0].hrefs.slice(0, common), 'core') : '';
for (const sh of sheets) {
  const core = coreTag ? common : 0;
  const rest = sh.hrefs.slice(core);
  const tags = coreTag + (rest.length ? bundle(rest, sh.file) : '');
  let next = sh.head, first = true;
  for (const m of sh.links) { next = next.replace(m[0], first ? tags : ''); first = false; }
  for (const m of sh.dropped) next = next.replace(m[0], '');
  fs.writeFileSync(sh.abs, next + sh.page.slice(sh.headEnd));
}
console.log(`[sync] CSS 묶음 ${bundles}개 → public/assets/bundle`);

// JS 묶기 — 페이지의 로컬 스크립트(시안 틀 + 리뉴얼 레이어 12~20개)를 둘로 줄인다:
//   공통 묶음(모든 페이지에 있는 파일 — 한 번 받으면 다른 페이지에서 캐시) + 페이지 묶음(그 페이지에만 있는 파일).
// 운영 변환(site-html.ts)이 외부 스크립트를 전부 defer로 돌리므로 실행은 문서 순서다. 묶음 둘을 </body> 앞에 두면
// CDN 라이브러리(Splitting) → 공통 → 페이지 순서가 된다. 파일은 모두 즉시 실행 함수라 하나씩 try로 감싸
// 한 파일의 오류가 뒤 파일을 막지 않게 한다(따로 받을 때와 같다). esbuild로 압축해 주석(작업 메모)도 빠진다.
const LOCAL_JS = /<script\b[^>]*\bsrc=["'](\/(?!\/)[^"']+\.js)(?:\?[^"']*)?["'][^>]*>\s*<\/script>\s*/g;
// 운영에서 쓰지 않는 시안 스크립트 — jQuery(+migrate)와 그것을 쓰는 두 파일(게시판·시안 문의 전송).
// 전송은 운영 레이어 ws-forms.js가, 파일 위젯은 main.js가 맡는다.
const DROP_JS = /^\/wp-includes\/|\/js\/CPT\//;
const scriptPages = fs.readdirSync(PAGES_OUT).flatMap((file) => {
  const abs = path.join(PAGES_OUT, file);
  let page = fs.readFileSync(abs, 'utf8');
  const tags = [...page.matchAll(LOCAL_JS)];
  if (!tags.length) return [];
  const hrefs = tags.map((m) => m[1]).filter((h) => !DROP_JS.test(h));
  for (const m of tags) page = page.replace(m[0], '');
  return [{ file, abs, page, hrefs }];
});
const inAll = (href) => scriptPages.every((p) => p.hrefs.includes(href));
const coreJs = scriptPages.length ? scriptPages[0].hrefs.filter(inAll) : [];
for (const p of scriptPages) {
  const order = p.hrefs.filter(inAll);
  if (order.join('|') !== coreJs.join('|')) throw new Error(`[sync] ${p.file}: 공통 스크립트 순서가 다른 페이지와 다릅니다`);
}
const IIFE = /^[!(]\s*(?:function\b|\(\s*\)\s*=>)/;
let jsBundles = 0;
function bundleJs(hrefs, label) {
  const code = hrefs
    .map((href) => {
      const src = path.join(SRC, href);
      if (!fs.existsSync(src)) throw new Error(`[sync] ${label}: JS 원본이 없습니다 ${href}`);
      bundledSources.add(neutral(href));
      const min = transformSync(neutral(fs.readFileSync(src, 'utf8')), { minify: true, target: 'es2019', charset: 'utf8', legalComments: 'none' }).code.trim();
      if (!IIFE.test(min)) throw new Error(`[sync] ${href}: 즉시 실행 함수가 아니라 묶을 수 없습니다(전역 선언이 깨질 수 있음)`);
      return `try{${min}}catch(e){console.error(e)}`;
    })
    .join('\n');
  const name = `${crypto.createHash('md5').update(code).digest('hex').slice(0, 12)}.js`;
  const out = path.join(BUNDLE_DIR, name);
  if (!fs.existsSync(out)) { fs.writeFileSync(out, code); jsBundles++; }
  return `<script src="/assets/bundle/${name}" defer></script>\n`;
}
const coreJsTag = coreJs.length ? bundleJs(coreJs, 'core') : '';
for (const p of scriptPages) {
  const rest = p.hrefs.filter((h) => !coreJs.includes(h));
  const tags = coreJsTag + (rest.length ? bundleJs(rest, p.file) : '');
  const end = p.page.lastIndexOf('</body>');
  if (end < 0) throw new Error(`[sync] ${p.file}: </body>가 없습니다`);
  fs.writeFileSync(p.abs, p.page.slice(0, end) + tags + p.page.slice(end));
}
console.log(`[sync] JS 묶음 ${jsBundles}개 → public/assets/bundle (공통 ${coreJs.length}개 파일)`);

// 페이지 사본 정리 — 시안이 만들어진 도구의 흔적을 지운다(자산 경로·이름은 neutral, 나머지는 여기서).
const WP_BODY_CLASS = /^(?:wp-.*|blog|page|page-id-\d+|page-template.*|postid-\d+|single|single-.*|.*-template-default)$/;
// 같은 사이트 링크를 누르는 순간 미리 받아 두는 규칙(브라우저가 지원할 때만). 시안에 있던 것은 다른 도구의 경로 목록이라 우리 것으로 바꾼다.
const SPECULATION = '<script type="speculationrules">{"prefetch":[{"source":"document","where":{"and":[{"href_matches":"/*"},{"not":{"href_matches":["/admin/*","/api/*","/assets/*","/*\\\\?(.+)"]}},{"not":{"selector_matches":"a[rel~=\\"nofollow\\"], a[download], a[target=_blank]"}}]},"eagerness":"conservative"}]}</script>';
function cleanPage(html) {
  let out = html
    // 블록 편집기 인라인 스타일(페이지당 약 14KB) — 그 클래스를 쓰는 마크업이 없다
    .replace(/<style id=["'](?:wp-[^"']*|classic-theme-styles-inline-css|global-styles-inline-css)["'][^>]*>[\s\S]*?<\/style>\s*/g, '')
    // 다른 도구의 서버 주소·nonce가 든 설정 조각(var x = {"ajaxUrl":…}) — 받는 스크립트는 값이 없으면 아무것도 하지 않는다
    .replace(/<script id=["'][^"']*-js-extra["'][^>]*>[\s\S]*?<\/script>\s*/g, '')
    .replace(/<script type=["']speculationrules["'][^>]*>[\s\S]*?<\/script>/g, SPECULATION)
    // 시안의 '링크 막기' 조각 중 다른 도구 주소를 보는 부분(그런 링크는 페이지에 없다)
    .replace(/\s*document\.addEventListener\('click',function\(e\)\{var a=e\.target\.closest&&e\.target\.closest\('a\[href\]'\);if\(!a\)return;var h=a\.getAttribute\('href'\)\|\|'';if\(h\.indexOf\('wp-admin\/admin-ajax\.php'\)>-1\)e\.preventDefault\(\);\},true\);/g, '')
    .replace(/<link\b[^>]*\bhref=["']\/wp-includes\/[^>]*>\s*/g, '')
    // 시안 head의 작업 표식·다른 도구의 API 링크·옛 공유 이미지 주소(운영 값은 render.ts가 새로 넣는다)
    .replace(/<meta\s+name=["']webslab-[^"']*["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+name=["']generator["'][^>]*>\s*/gi, '')
    .replace(/<link\b[^>]*(?:api\.w\.org|wp-json|xmlrpc|oembed)[^>]*>\s*/gi, '')
    .replace(/<meta\b[^>]*\bcontent=["']\/wp-content\/uploads\/[^>]*>\s*/gi, '')
    .replace(/<body\b[^>]*\bclass="([^"]*)"/i, (tag, cls) =>
      tag.replace(`class="${cls}"`, `class="${cls.split(/\s+/).filter((c) => c && !WP_BODY_CLASS.test(c)).join(' ')}"`));
  return neutral(out);
}
for (const file of fs.readdirSync(PAGES_OUT)) {
  const abs = path.join(PAGES_OUT, file);
  fs.writeFileSync(abs, cleanPage(fs.readFileSync(abs, 'utf8')));
}

// 묶음에 들어간 원본은 public에 남기지 않고, 남는 글자 파일(CSS·JS·SVG)과 파일 이름에도 같은 이름 바꾸기를 적용한다.
// 이미 압축된 묶음(*.min.js, three 묶음, 방금 만든 bundle/)은 건드리지 않는다.
for (const href of bundledSources) fs.rmSync(path.join(ROOT, 'public', href), { force: true });
const MINIFIED = /\.min\.js$|philosophy-globe|\/assets\/bundle\//;
for (const abs of walk(path.join(ROOT, 'public/assets'))) {
  const rel = '/' + path.relative(path.join(ROOT, 'public'), abs).split(path.sep).join('/');
  if (/\.(css|js|svg)$/.test(abs) && !MINIFIED.test(rel)) {
    const text = fs.readFileSync(abs, 'utf8');
    const next = neutral(text);
    if (next !== text) fs.writeFileSync(abs, next);
  }
  const base = path.basename(abs);
  if (neutralName(base) !== base) fs.renameSync(abs, path.join(path.dirname(abs), neutralName(base)));
}

// 참조 검사: 페이지 HTML + 에셋 CSS/JS 전체에서 경로(또는 CSS 상대경로 꼬리)가 한 번도 안 나오면 제거
const assetFiles = ASSET_DIRS.flatMap((d) => walk(path.join(ROOT, 'public', d)));
const haystack = [
  ...fs.readdirSync(PAGES_OUT).map((f) => path.join(PAGES_OUT, f)),
  ...assetFiles.filter((f) => /\.(css|js)$/.test(f)),
]
  .map((f) => fs.readFileSync(f, 'utf8'))
  .join('\n');
let pruned = 0;
for (const abs of assetFiles) {
  const rel = '/' + path.relative(path.join(ROOT, 'public'), abs).split(path.sep).join('/');
  const tail = rel.match(/\/assets\/(.*)$/)?.[1];
  const keys = [rel, tail, rel.split('/').slice(-2).join('/')].filter(Boolean);
  if (!keys.some((k) => haystack.includes(k))) {
    fs.rmSync(abs);
    pruned++;
  }
}
for (const dir of ASSET_DIRS) removeEmptyDirs(path.join(ROOT, 'public', dir));
const kept = ASSET_DIRS.flatMap((d) => walk(path.join(ROOT, 'public', d))).length;
console.log(`[sync] 에셋 ${kept}개 → public/{${ASSET_DIRS.join(',')}} (미참조·제외 ${pruned}개 정리)`);

// 흔적 검사 — 내보내는 파일(public/assets의 이름·글자 파일)에 시안 도구의 이름·경로가 남으면 실패한다.
// 페이지 사본은 주석(운영 변환이 지운다)에 메모가 남을 수 있어 주석 밖만 본다. 테스트(site-html.test.ts)도 같은 것을 검사한다.
const TRACE = /unwebs|wp-content|wp-includes|wp-admin|wp-json|admin-ajax|wordpress/i;
const leaks = [];
for (const abs of walk(path.join(ROOT, 'public/assets'))) {
  const rel = path.relative(ROOT, abs);
  if (TRACE.test(rel)) leaks.push(`${rel} (파일 이름)`);
  else if (/\.(css|js|svg|json|html|txt)$/.test(abs) && !/philosophy-globe/.test(abs)) {
    const hit = fs.readFileSync(abs, 'utf8').match(TRACE);
    if (hit) leaks.push(`${rel} (${hit[0]})`);
  }
}
for (const file of fs.readdirSync(PAGES_OUT)) {
  // 페이지 본문에는 '워드프레스'를 다루는 칼럼 링크(/column/wordpress-vs-custom)가 있어 그 낱말은 보지 않는다
  const hit = fs.readFileSync(path.join(PAGES_OUT, file), 'utf8').replace(/<!--[\s\S]*?-->/g, '').match(/unwebs|wp-content|wp-includes|wp-admin|wp-json|admin-ajax/i);
  if (hit) leaks.push(`src/site/pages/${file} (${hit[0]})`);
}
if (leaks.length) {
  console.error(`[sync] 시안 도구 흔적이 남았습니다:\n  ${leaks.slice(0, 20).join('\n  ')}`);
  process.exit(1);
}

function removeEmptyDirs(dir) {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.isDirectory()) removeEmptyDirs(path.join(dir, ent.name));
  }
  if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
}

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((ent) => {
    const abs = path.join(dir, ent.name);
    return ent.isDirectory() ? walk(abs) : [abs];
  });
}
