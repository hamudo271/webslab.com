import { siteConfig } from '@/config/site';
import { brand } from '@/config/brand';
import { llmsTxt } from '@/lib/llms';
import { extractFaqs } from '@/lib/site-html';
import { getSitePage } from '@/site/registry';
import { getColumnFeed } from '@/lib/column-feed';
import { columnPosts } from '@/data/columnPosts';
import { portfolios } from '@/data/portfolios';
import { notices } from '@/data/notices';
import { noticeText, orderNotices } from '@/site/notice';

// AI 검색용 사이트 요약 — 본문은 lib/llms.ts. 칼럼 목록은 사이트맵과 같게 관리자(DB) 발행글까지 싣는다(2026-12-15).
export const dynamic = 'force-dynamic';

export async function GET() {
  const feed = await getColumnFeed();
  const text = llmsTxt({
    base: siteConfig.baseUrl.replace(/\/$/, ''),
    brand,
    faqs: extractFaqs(getSitePage('/faq').html),
    posts: columnPosts,
    feed,
    cases: portfolios,
    notices: orderNotices(notices).map((n) => ({ no: n.no, date: n.date, title: n.title, text: noticeText(n) })),
  });
  return new Response(text, {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=600, s-maxage=600' },
  });
}
