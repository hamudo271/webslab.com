import { describe, expect, it } from 'vitest';
import { naverGroup, summarizeNaverInflow } from './naver-inflow';

describe('naverGroup', () => {
  it('GA4에 실제로 잡힌 네이버 소스를 묶음으로 나눈다', () => {
    expect(naverGroup('naver', 'organic')).toBe('search');
    expect(naverGroup('m.search.naver.com', 'referral')).toBe('search');
    expect(naverGroup('blog.naver.com', 'referral')).toBe('blog');
    expect(naverGroup('m.blog.naver.com', 'referral')).toBe('blog');
    expect(naverGroup('blog.naverblogwidget.com', 'referral')).toBe('blog');
    expect(naverGroup('ad.search.naver.com', 'referral')).toBe('ads');
    expect(naverGroup('m.ad.search.naver.com', 'referral')).toBe('ads');
    expect(naverGroup('naver.com', 'referral')).toBe('etc');
  });
  it('네이버가 아니거나 광고 검수 봇이면 뺀다', () => {
    expect(naverGroup('google', 'organic')).toBeNull();
    expect(naverGroup('(direct)', '(none)')).toBeNull();
    expect(naverGroup('nsa-aet.sentinel.navercorp.com', 'referral')).toBeNull();
  });
});

describe('summarizeNaverInflow', () => {
  it('묶음별 합계와 구글 자연 검색 비교값을 낸다', () => {
    const s = summarizeNaverInflow([
      { source: 'naver', medium: 'organic', sessions: 21 },
      { source: 'm.search.naver.com', medium: 'referral', sessions: 14 },
      { source: 'blog.naver.com', medium: 'referral', sessions: 32 },
      { source: 'ad.search.naver.com', medium: 'referral', sessions: 2 },
      { source: 'google', medium: 'organic', sessions: 39 },
      { source: 'nsa-aet.sentinel.navercorp.com', medium: 'referral', sessions: 1 },
    ]);
    expect(s.total).toBe(69);
    expect(s.googleOrganic).toBe(39);
    expect(s.groups.map((g) => [g.group, g.sessions])).toEqual([
      ['search', 35],
      ['blog', 32],
      ['ads', 2],
    ]);
  });
});
