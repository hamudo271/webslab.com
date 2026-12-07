// 네이버 유입 분류 — GA4의 세션 소스(sessionSource·sessionMedium)를 관리자 통계용 묶음으로 나눈다.
// 네이버 애널리틱스는 데이터를 꺼내는 공개 API가 없어서, 관리자 통계의 네이버 유입은 GA4 데이터로 보여 준다.
// 네이버 검색은 검색어를 넘기지 않아(리퍼러가 https://search.naver.com/ 까지만) 검색어는 네이버 애널리틱스에서만 보인다.

export type NaverGroup = 'search' | 'blog' | 'ads' | 'etc';

export const NAVER_GROUP_LABEL: Record<NaverGroup, string> = {
  search: '네이버 검색',
  blog: '네이버 블로그',
  ads: '네이버 검색광고',
  etc: '기타 네이버',
};

/** 네이버 유입이면 묶음, 아니면 null. 네이버 광고 검수 봇(sentinel.navercorp.com)은 방문이 아니라 뺀다. */
export function naverGroup(source: string, medium: string): NaverGroup | null {
  const s = source.toLowerCase();
  if (!s.includes('naver') || s.includes('navercorp.com')) return null;
  if (s.includes('ad.search.naver.com') || medium.toLowerCase() === 'cpc') return 'ads';
  if (s === 'naver' || s.endsWith('search.naver.com')) return 'search';
  if (s.includes('blog.naver.com') || s.includes('naverblogwidget.com')) return 'blog';
  return 'etc';
}

export type NaverInflow = {
  total: number;
  groups: { group: NaverGroup; label: string; sessions: number }[];
  /** 같은 기간 구글 자연 검색 세션 — 비교용 */
  googleOrganic: number;
};

/** GA4 행([소스, 매체, 세션]) → 네이버 묶음별 합계 + 구글 자연 검색 */
export function summarizeNaverInflow(rows: { source: string; medium: string; sessions: number }[]): NaverInflow {
  const sums: Record<NaverGroup, number> = { search: 0, blog: 0, ads: 0, etc: 0 };
  let googleOrganic = 0;
  for (const r of rows) {
    if (r.source.toLowerCase() === 'google' && r.medium.toLowerCase() === 'organic') googleOrganic += r.sessions;
    const g = naverGroup(r.source, r.medium);
    if (g) sums[g] += r.sessions;
  }
  const groups = (Object.keys(sums) as NaverGroup[])
    .map((group) => ({ group, label: NAVER_GROUP_LABEL[group], sessions: sums[group] }))
    .filter((g) => g.group !== 'etc' || g.sessions > 0);
  return { total: groups.reduce((n, g) => n + g.sessions, 0), groups, googleOrganic };
}
