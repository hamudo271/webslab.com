// 리뉴얼 페이지 렌더 — 원본 HTML + 운영 head(SEO·분석·폼 스크립트) → Response.
// 페이지 라우트(src/app/**/route.ts)는 전부 이 파일의 함수 하나만 부른다.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { brand } from '@/config/brand';
import { analytics } from '@/config/analytics';
import { siteConfig, absoluteUrl } from '@/config/site';
import { STATIC_PAGE_DATES, STATIC_PAGE_PUBLISHED } from '@/lib/seo-policy';
import {
  breadcrumbJsonLd,
  localBusinessJsonLd,
  organizationJsonLd,
  webPageJsonLd,
  websiteJsonLd,
} from '@/lib/jsonld';
import { contentSecurityPolicy, inlineScriptHashes, readMeta, readTitle, renderHeadMeta, replaceMain, toProductionHtml } from '@/lib/site-html';
import { analyticsBodyStart, analyticsHead, analyticsInjectsInline, analyticsScriptSources } from '@/lib/site-analytics';
import { getSitePage, SHELL_HTML, SITE_PAGES, type Crumb, type SitePage } from './registry';

/** 기본 공유 이미지 (scripts/build_column_og.py가 회사소개서 표지 스타일로 생성) */
const DEFAULT_OG = { path: siteConfig.defaultOgImage, width: 1200, height: 630 };

/** 글자 쪼개기 라이브러리(Splitting)를 받는 CDN — 페이지가 쓰는 외부 스크립트는 이것과 분석 도구뿐이다 */
const SCRIPT_CDN = 'https://cdn.jsdelivr.net';

const versions = new Map<string, string>();
const contents = new Map<string, string>();

/** 운영 레이어 파일(폼 연결 JS·운영 CSS·영상 재생 JS). 원본은 src/site/layer, 내보내는 것은 그 압축본인 public/site
 *  (scripts/build-layer.mjs — pnpm build가 먼저 돌린다). 개발 서버는 원본을 매번 새로 읽어, 고치면 바로 보인다. */
const DEV = process.env.NODE_ENV === 'development';
function readSiteAsset(file: string): string {
  if (DEV) {
    try {
      return fs.readFileSync(path.join(process.cwd(), 'src/site/layer', file), 'utf8');
    } catch {
      /* 레이어 원본이 아닌 파일(public/site에만 있는 것)은 아래로 */
    }
  }
  let s = contents.get(file);
  if (s === undefined) {
    try {
      s = fs.readFileSync(path.join(process.cwd(), 'public/site', file), 'utf8');
    } catch {
      s = '';
    }
    contents.set(file, s);
  }
  return s;
}

/** public/site/* 파일 내용 해시 — 배포마다 CDN·브라우저 캐시를 확실히 갈아끼운다 */
function assetVersion(file: string): string {
  let v = versions.get(file);
  if (!v) {
    v = crypto.createHash('md5').update(readSiteAsset(file)).digest('hex').slice(0, 8) || 'v1';
    versions.set(file, v);
  }
  return v;
}

/** 첫 화면에 꼭 필요한 작은 운영 파일(폼 연결 JS·운영 CSS)은 요청을 따로 보내지 않고 HTML에 넣는다 —
 *  렌더를 막는 요청이 둘 줄어 느린 회선에서 수백 ms. 파일이 비어 있으면(테스트 등) 링크로 돌아간다. */
function inlineScript(file: string): string {
  const s = readSiteAsset(file);
  return s && !s.includes('</script') ? `<script>${s}</script>` : `<script src="/site/${file}?v=${assetVersion(file)}"></script>`;
}
function inlineStyle(file: string): string {
  const s = readSiteAsset(file);
  return s && !s.includes('</style') ? `<style>${s}</style>` : `<link rel="stylesheet" href="/site/${file}?v=${assetVersion(file)}">`;
}

const abs = (src: string) => (/^https?:\/\//.test(src) ? src : absoluteUrl(src));

export type RenderInput = {
  raw: string;
  path: string;
  title: string;
  description: string;
  ogImage?: string;
  ogImageSize?: { width: number; height: number };
  ogType?: 'website' | 'article';
  publishedTime?: string;
  modifiedTime?: string;
  jsonLd: object[];
  noindex?: boolean;
};

export function renderHtml(input: RenderInput): string {
  const ogImage = input.ogImage ? abs(input.ogImage) : absoluteUrl(DEFAULT_OG.path);
  const ogSize = input.ogImage ? input.ogImageSize : DEFAULT_OG;
  const headStart = [
    // 폼 연결 스크립트는 테마 스크립트보다 먼저 submit을 받아야 해서 동기(인라인)
    headScripts(),
    renderHeadMeta({
      path: input.path,
      canonical: absoluteUrl(input.path),
      title: input.title,
      description: input.description,
      ogImage,
      ogImageWidth: ogSize?.width,
      ogImageHeight: ogSize?.height,
      ogType: input.ogType,
      publishedTime: input.publishedTime,
      modifiedTime: input.modifiedTime,
      siteName: brand.nameKo,
      locale: siteConfig.locale,
      verification: {
        google: analytics.verification.google || undefined,
        naver: analytics.verification.naver || undefined,
      },
      rssUrl: absoluteUrl('/rss.xml'),
      jsonLd: input.jsonLd,
      noindex: input.noindex,
    }),
  ].join('\n');
  const headEnd = [
    inlineStyle('ws-site.css'),
    // 자동 재생 영상을 화면에 보일 때만 재생(site-html.ts가 autoplay를 data-ws-autoplay로 바꾼다)
    `<script src="/site/ws-media.js?v=${assetVersion('ws-media.js')}" defer></script>`,
  ].join('\n');
  return toProductionHtml(input.raw, {
    title: input.title,
    headStart,
    headEnd,
    bodyStart: analyticsBodyStart(),
  });
}

function crumbsFor(page: SitePage): Crumb[] {
  return [{ name: '홈', path: '/' }, ...(page.parents ?? []), { name: page.name, path: page.path }];
}

/** 등록된 리뉴얼 페이지 1장. mutate로 본문 일부(예: 칼럼 목록)를 먼저 바꿀 수 있다. */
export function sitePageHtml(pagePath: string, mutate?: (raw: string) => string, moreJsonLd: object[] = []): string {
  const page = getSitePage(pagePath);
  const description = page.description ?? readMeta(page.html, 'description') ?? brand.description;
  const webPage = webPageJsonLd({
    path: page.path,
    name: page.path === '/' ? brand.nameKo : page.name,
    description,
    type: page.pageType,
    datePublished: STATIC_PAGE_PUBLISHED[page.path],
    dateModified: page.modified ?? STATIC_PAGE_DATES[page.path] ?? STATIC_PAGE_DATES['/'],
  });
  const jsonLd =
    page.path === '/'
      ? [organizationJsonLd(), websiteJsonLd(), localBusinessJsonLd(), webPage]
      : [webPage, breadcrumbJsonLd(crumbsFor(page))];
  return renderHtml({
    raw: mutate ? mutate(page.html) : page.html,
    path: page.path,
    title: page.title ?? readTitle(page.html),
    description,
    ogImage: page.ogImage,
    jsonLd: [...jsonLd, ...(page.extraJsonLd?.(page.html) ?? []), ...moreJsonLd],
  });
}

export type ShellInput = Omit<RenderInput, 'raw'> & { main: string; mainClass: string };

/** 리뉴얼 헤더·푸터 셸 + 임의 본문 (칼럼 상세·약관·404) */
export function shellHtml(input: ShellInput): string {
  const { main, mainClass, ...rest } = input;
  return renderHtml({ ...rest, raw: replaceMain(SHELL_HTML, main, mainClass) });
}

/** head·body 맨 앞에 우리가 넣는 운영 조각(폼 연결 스크립트·분석 도구) */
const headScripts = () => [inlineScript('ws-forms.js'), analyticsHead()].join('\n');

let templateHashes: string[] | undefined;
let trustedHashes: Set<string> | undefined;

/** 실행을 허용할 인라인 스크립트의 해시 — **레포에 있는 것만**: 페이지 틀(src/site/pages)과 운영 조각.
 *  응답 HTML에서 뽑지 않는다. 본문에 들어가는 동적 내용(관리자 글·공지 등)에 스크립트가 끼어들어도 이 목록에 없어 돌지 않는다. */
export function trustedScriptHashes(): ReadonlySet<string> {
  if (trustedHashes && !DEV) return trustedHashes;
  templateHashes ??= [...SITE_PAGES.map((p) => p.html), SHELL_HTML].flatMap((raw) =>
    inlineScriptHashes(toProductionHtml(raw, { title: '', headStart: '', headEnd: '' })),
  );
  trustedHashes = new Set([...templateHashes, ...inlineScriptHashes(`${headScripts()}\n${analyticsBodyStart()}`)]);
  return trustedHashes;
}

/** 리뉴얼 페이지 HTML 응답. 본문은 빌드 시점에 정해지므로 CDN이 10분 들고 있어도 된다(배포마다 새 빌드).
 *  Cloudflare는 HTML을 기본으로 캐시하지 않는다 — 대시보드에 "HTML 캐시" Cache Rule(/admin·/api 제외)을 만들면
 *  이 헤더대로 엣지에서 바로 응답해 원서버(Railway) 왕복 ~1초가 사라진다. 브라우저는 매번 재검증(max-age=0). */
export function htmlResponse(html: string, status = 200, edgeSeconds = 600): Response {
  return new Response(html, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      // 공개 페이지 전용 CSP — 레포의 틀·운영 조각에서 온 인라인 스크립트(해시)와 허용한 외부 주소만 실행된다.
      // (next.config.mjs의 기본 CSP는 관리자·API 등 나머지 경로용. 같은 헤더라 이 값이 그것을 대신한다)
      'content-security-policy': contentSecurityPolicy(
        html,
        [SCRIPT_CDN, ...analyticsScriptSources()],
        analyticsInjectsInline(),
        trustedScriptHashes(),
      ),
      ...(status === 200
        ? { 'cache-control': `public, max-age=0, s-maxage=${edgeSeconds}, stale-while-revalidate=86400`, 'cdn-cache-control': `max-age=${edgeSeconds}` }
        : { 'cache-control': 'no-store' }),
    },
  });
}
