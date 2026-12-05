import { NextResponse } from 'next/server';
import { urlsetXml } from '@/lib/xml';
import { getPageEntries } from '@/lib/sitemap-data';

// /column lastmod가 DB 최신 발행글을 따라가야 해서 동적
export const dynamic = 'force-dynamic';

export async function GET() {
  const xml = urlsetXml(await getPageEntries());
  return new NextResponse(xml, {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      // 다른 사이트맵처럼 10분 — 1시간이면 새 페이지 배포 뒤 Cloudflare가 옛 목록을 오래 내준다(2026-12-05)
      'cache-control': 'public, max-age=600, s-maxage=600',
    },
  });
}
