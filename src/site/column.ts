// 전문 칼럼 — 리뉴얼 셸 안에 들어가는 목록 줄·상세 본문 HTML.
// 목록은 column-v2(2026-12-10, 홈과 같은 결 — 최근 글 판·분류 알약·검색·더 보기)의 마크업을 그리고, 글은 정적 칼럼 + 관리자(DB) 발행글을 함께 보여준다.

import { escapeHtml as e } from '@/lib/site-html';
import type { ColumnListItem } from '@/lib/column-feed';
import type { ColumnPost } from '@/data/columnPosts';
import type { Author } from '@/data/authors';
import { columnGuides, type ColumnGuide } from '@/data/columnGuides';

/** 목록 탭 분류 — 글 카테고리(POST_CATEGORIES)를 6개 묶음으로. 시안의 분류(제작·리뉴얼 등)를 그대로 잇는다. */
export const COLUMN_GROUPS: { name: string; categories: string[] }[] = [
  { name: '견적·준비', categories: ['비용·견적', '업체 선정', '일정·프로세스'] },
  { name: '제작·리뉴얼', categories: ['리뉴얼', 'B2B 전략', '제조업', '물류·무역', '의료·병원', '업종별 가이드'] },
  { name: 'SEO·CMS', categories: ['SEO', 'SEO·마이그레이션', 'CMS·운영'] },
  { name: '디자인·UX', categories: ['디자인·UX', '공공·접근성'] },
  { name: '기술·플랫폼', categories: ['기술·플랫폼'] },
  { name: '운영·유지보수', categories: ['운영·유지보수'] },
];

export function columnGroupOf(category: string): string {
  return COLUMN_GROUPS.find((g) => g.categories.includes(category))?.name ?? '제작·리뉴얼';
}

/**
 * 본문 표에 칸 이름을 붙인다(2026-12-16 가독성). 머리줄(thead th)이 있는 표만 `ws-cards`를 달고
 * 각 칸(td)에 `data-label="머리 글자"`를 넣는다 — 좁은 화면(≤768px)에서 ws-site.css가 표를 줄마다 카드로 세워
 * 오른쪽 칸이 화면 밖으로 밀려 안 보이던 문제를 없앤다. 넓은 화면은 표 그대로.
 */
export function labelTableCells(html: string): string {
  return html.replace(/<table\b([^>]*)>([\s\S]*?)<\/table>/gi, (whole, attrs: string, inner: string) => {
    const head = inner.match(/<thead\b[^>]*>([\s\S]*?)<\/thead>/i)?.[1];
    if (!head) return whole;
    const labels = [...head.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map((m) =>
      e(m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()),
    );
    if (labels.length < 2) return whole;
    const body = inner.replace(/<tbody\b[^>]*>[\s\S]*?<\/tbody>/gi, (tbody) =>
      tbody.replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi, (tr) => {
        let i = 0;
        return tr.replace(/<td\b(?![^>]*data-label)([^>]*)>/gi, (_m, rest: string) => {
          const label = labels[i++];
          return label ? `<td data-label="${label}"${rest}>` : `<td${rest}>`;
        });
      }),
    );
    const cls = /\bclass="/.test(attrs) ? attrs.replace(/\bclass="/, 'class="ws-cards ') : `${attrs} class="ws-cards"`;
    return `<table${cls}>${body}</table>`;
  });
}

const seoulDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' });

/** ISO(날짜 또는 일시) → YYYY-MM-DD (한국 시간) */
export function isoDay(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  return seoulDate.format(new Date(iso));
}

const dotted = (iso: string) => isoDay(iso).replace(/-/g, '.');

const ARROW =
  '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 15 15 5m0 0H7.5M15 5v7.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SEARCH_ICON =
  '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="5.75" stroke="currentColor" stroke-width="1.7"/><path d="m13.5 13.5 3.5 3.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';

/** 맨 위에 크게 보여 줄 최신 글 수(전체 보기에서만 — 목록에서는 이 글들을 접어 두고, 분류·검색 때는 다시 목록에 넣는다) */
export const COLUMN_FEATURED = 3;

const meta = (it: ColumnListItem) =>
  `<span class="col-meta"><time datetime="${isoDay(it.publishedAt)}">${dotted(it.publishedAt)}</time><span>${it.readMinutes}분 분량</span></span>`;

/** '상황별 추천 가이드'(2026-12-15) — 묶음마다 읽는 순서대로 글을 잇는다. 목록에 없는 슬러그는 건너뛴다. */
export function renderColumnGuides(items: ColumnListItem[], guides: ColumnGuide[] = columnGuides): string {
  const bySlug = new Map(items.map((it) => [it.slug, it]));
  const cards = guides
    .map((g) => {
      const posts = g.slugs.map((s) => bySlug.get(s)).filter((it): it is ColumnListItem => Boolean(it));
      if (!posts.length) return '';
      return `<li class="col-guide"><h3 class="col-guide__q">${e(g.question)}</h3><p class="col-guide__note">${e(g.note)}</p><ol class="col-guide__steps">${posts
        .map(
          (it, i) =>
            `<li><a href="/column/${encodeURIComponent(it.slug)}"><span class="col-guide__no">${i + 1}</span><span class="col-guide__title">${e(it.title)}</span><span class="col-go">${ARROW}</span></a></li>`,
        )
        .join('')}</ol></li>`;
    })
    .filter(Boolean);
  if (!cards.length) return '';
  return `<section class="col-guides" aria-labelledby="col-guides-title">
<h2 class="col-feat__title" id="col-guides-title">상황별 추천 가이드</h2>
<ul class="col-guides__grid">${cards.join('')}</ul>
</section>`;
}

/** 분류 탭 + 검색 + 최신 글 + 목록(ol) — 2026-12-10 홈·서비스와 같은 결(옅은 회색 바탕·흰 둥근 판·Toss 팔레트)로 다시 짰다. */
export function renderColumnList(items: ColumnListItem[]): string {
  const groups = COLUMN_GROUPS.map((g) => ({
    name: g.name,
    count: items.filter((it) => columnGroupOf(it.category) === g.name).length,
  })).filter((g) => g.count > 0);

  const tabs = [
    `<li><button type="button" data-cat="all" aria-pressed="true">전체<small>${items.length}</small></button></li>`,
    ...groups.map(
      (g) =>
        `<li><button type="button" data-cat="${e(g.name)}" aria-pressed="false">${e(g.name)}<small>${g.count}</small></button></li>`,
    ),
  ].join('');

  const featured = items.slice(0, COLUMN_FEATURED);
  const feat = featured.length
    ? `<section class="col-feat" aria-labelledby="col-feat-title">
<h2 class="col-feat__title" id="col-feat-title">최근 올라온 글</h2>
<ul class="col-feat__grid">${featured
        .map(
          (it, i) =>
            `<li class="col-card${i === 0 ? ' col-card--lead' : ''}"><a href="/column/${encodeURIComponent(it.slug)}"><span class="col-tag">${e(it.category)}</span><strong class="col-card__title">${e(it.title)}</strong><span class="col-card__excerpt">${e(it.excerpt)}</span><span class="col-card__foot">${meta(it)}<span class="col-go">${ARROW}</span></span></a></li>`,
        )
        .join('')}</ul>
</section>`
    : '';

  const rows = items
    .map(
      (it, i) =>
        `<li class="col-row" data-cat="${e(columnGroupOf(it.category))}"${i < COLUMN_FEATURED ? ' data-feat=""' : ''}><a href="/column/${encodeURIComponent(it.slug)}"><span class="col-row__body"><span class="col-tag">${e(it.category)}</span><strong class="col-row__title">${e(it.title)}</strong><span class="col-row__excerpt">${e(it.excerpt)}</span>${meta(it)}</span><span class="col-go">${ARROW}</span></a></li>`,
    )
    .join('\n');

  return `${renderColumnGuides(items)}
${feat}
<div class="col-bar">
<ul class="col-tabs" aria-label="칼럼 분류">${tabs}</ul>
<div class="col-search" role="search"><label class="col-search__box">${SEARCH_ICON}<span class="col-sr">칼럼 검색</span><input type="search" placeholder="궁금한 내용을 검색해 보세요" autocomplete="off" enterkeyhint="search"></label></div>
</div>
<div class="col-panel">
<p class="col-count" aria-live="polite"><span class="col-count__label">전체 글</span><b>${items.length}</b>편</p>
<ol class="col-list">
${rows}
</ol>
<div class="col-empty" hidden><p><b>찾는 글이 없어요.</b>다른 낱말로 찾아보거나 전체 글을 둘러보세요.</p><button type="button" class="col-reset">전체 글 보기</button></div>
<p class="col-loadmore" hidden><button type="button" class="col-loadmore__btn">더 보기<small></small></button></p>
</div>`;
}

/** /column 원본 HTML의 목록 부분 교체 + "웹스랩 사이트에서 전체 칼럼 보기"(시안용 외부 링크) 제거 */
export function applyColumnList(raw: string, items: ColumnListItem[]): string {
  const start = raw.indexOf('<div class="col-bar">');
  const end = raw.indexOf('</ol>', start);
  if (start < 0 || end < 0) throw new Error('칼럼 목록 자리(col-bar ~ col-list)를 찾지 못했습니다.');
  return (raw.slice(0, start) + renderColumnList(items) + raw.slice(end + '</ol>'.length)).replace(
    /<p class="col-more">[\s\S]*?<\/p>/,
    '',
  );
}

// ---------------------------------------------------------------------------
// 상세
// ---------------------------------------------------------------------------

export type ArticleView = {
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  publishedAt: string;
  modifiedAt?: string;
  readMinutes: number;
  cover?: string | null;
  author: Author;
  bodyHtml: string;
  tldr?: string;
  directAnswer?: string;
  faqs?: { question: string; answer: string }[];
  related?: Pick<ColumnPost, 'slug' | 'title' | 'category' | 'excerpt'>[];
  cta: { title: string; description: string; serviceHref: string; serviceLabel: string; buttonLabel?: string };
};

/** 본문 표지 — 사이트가 만든 칼럼 표지(/images/column/*.png)는 옆에 같은 이름의 webp가 있어(build_column_og.py)
 *  그쪽을 먼저 쓴다(69KB → 약 14KB). PNG는 OG·RSS·사이트맵용으로 그대로. DB 글(Cloudinary)은 원본 그대로. */
export function coverImg(src: string, alt: string): string {
  const img = `<img src="${e(src)}" width="1200" height="630" alt="${e(alt)}" fetchpriority="high">`;
  return /^\/images\/column\/[\w-]+\.png$/.test(src)
    ? `<picture><source srcset="${e(src.replace(/\.png$/, '.webp'))}" type="image/webp">${img}</picture>`
    : img;
}

export function renderArticle(a: ArticleView): string {
  const group = columnGroupOf(a.category);
  const showModified = a.modifiedAt && isoDay(a.modifiedAt) !== isoDay(a.publishedAt);

  const summary =
    a.tldr || a.directAnswer
      ? `<aside class="ws-article__summary" aria-label="핵심 요약">
<p class="ws-article__summary-label">핵심 요약</p>
${a.tldr ? `<p>${e(a.tldr)}</p>` : ''}
${a.directAnswer ? `<p class="ws-article__answer"><b>한 줄 답</b>${e(a.directAnswer)}</p>` : ''}
</aside>`
      : '';

  const faqs = a.faqs?.length
    ? `<section class="ws-article__faq" aria-labelledby="faq-title">
<h2 id="faq-title">자주 묻는 질문</h2>
${a.faqs
  .map(
    (f) =>
      `<details class="ws-article__qa"><summary><span class="ws-article__q">Q</span>${e(f.question)}</summary><p>${e(f.answer)}</p></details>`,
  )
  .join('\n')}
</section>`
    : '';

  const related = a.related?.length
    ? `<section class="ws-article__related" aria-labelledby="related-title">
<h2 id="related-title">함께 읽으면 좋은 글</h2>
<ul>${a.related
        .map(
          (r) =>
            `<li><a href="/column/${encodeURIComponent(r.slug)}"><span>${e(r.category)}</span><strong>${e(r.title)}</strong><small>${e(r.excerpt)}</small></a></li>`,
        )
        .join('')}</ul>
</section>`
    : '';

  return `<article class="ws-article">
<div class="ws-article__inner">
<nav class="ws-article__crumbs" aria-label="현재 위치"><a href="/">홈</a><span aria-hidden="true">/</span><a href="/column">전문 칼럼</a></nav>
<header class="ws-article__head">
<p class="ws-article__cat"><a href="/column#${encodeURIComponent(group)}">${e(a.category)}</a></p>
<h1 class="ws-article__title">${e(a.title)}</h1>
<p class="ws-article__lead">${e(a.excerpt)}</p>
<p class="ws-article__meta"><span>${e(a.author.name)} · ${e(a.author.role)}</span><time datetime="${isoDay(a.publishedAt)}">${dotted(a.publishedAt)}</time>${showModified ? `<span>수정 <time datetime="${isoDay(a.modifiedAt!)}">${dotted(a.modifiedAt!)}</time></span>` : ''}<span>${a.readMinutes}분 분량</span></p>
</header>
${a.cover ? `<figure class="ws-article__cover">${coverImg(a.cover, a.title)}</figure>` : ''}
${summary}
<div class="ws-prose">${labelTableCells(a.bodyHtml)}</div>
${faqs}
<aside class="ws-article__author" aria-label="글쓴이">
<p class="ws-article__author-name">${e(a.author.name)}<span>${e(a.author.role)}</span></p>
<p>${e(a.author.bio)}</p>
</aside>
${related}
<aside class="ws-article__cta">
<h2>${e(a.cta.title)}</h2>
<p>${e(a.cta.description)}</p>
<div class="ws-article__cta-actions"><a class="ws-btn ws-btn--primary" href="/contact">${e(a.cta.buttonLabel ?? '무료 상담 신청하기')}</a><a class="ws-btn" href="${e(a.cta.serviceHref)}">${e(a.cta.serviceLabel)}</a></div>
</aside>
<p class="ws-article__back"><a href="/column">← 칼럼 목록으로</a></p>
</div>
</article>`;
}

/** 없는 글 */
export function renderArticleNotFound(): string {
  return `<section class="ws-doc ws-doc--center">
<div class="ws-doc__inner">
<p class="ws-doc__label">404</p>
<h1 class="ws-doc__title">글을 찾을 수 없어요</h1>
<p class="ws-doc__lead">주소가 바뀌었거나 삭제된 글이에요. 전체 칼럼 목록에서 다시 찾아보세요.</p>
<p class="ws-doc__actions"><a class="ws-btn ws-btn--primary" href="/column">칼럼 목록 보기</a><a class="ws-btn" href="/">홈으로</a></p>
</div>
</section>`;
}
