import { describe, expect, it } from 'vitest';
import { columnPosts } from '@/data/columnPosts';
import { validateColumnPosts } from './column-validation';

const completePost = {
  slug: 'sample-a',
  primaryKeyword: '샘플 키워드 A',
  body: `<p>${'검증 가능한 본문입니다. '.repeat(100)}</p>`,
  relatedSlugs: ['sample-b', 'sample-c'],
  serviceHref: '/service',
};

describe('validateColumnPosts', () => {
  it('accepts complete posts with unique slugs, keywords, and valid links', () => {
    const posts = [
      completePost,
      {
        ...completePost,
        slug: 'sample-b',
        primaryKeyword: '샘플 키워드 B',
        relatedSlugs: ['sample-a', 'sample-c'],
      },
      {
        ...completePost,
        slug: 'sample-c',
        primaryKeyword: '샘플 키워드 C',
        relatedSlugs: ['sample-a', 'sample-b'],
      },
    ];

    expect(validateColumnPosts(posts)).toEqual([]);
  });

  it('rejects duplicate keywords, placeholder copy, thin bodies, and broken links', () => {
    const posts = [
      completePost,
      {
        ...completePost,
        slug: 'sample-b',
        body: '<p>TODO</p>',
        relatedSlugs: ['missing', 'sample-a'],
      },
    ];

    expect(validateColumnPosts(posts)).toEqual(
      expect.arrayContaining([
        'duplicate keyword: 샘플 키워드 A',
        'thin body: sample-b',
        'placeholder: sample-b',
        'invalid related slug: sample-b:missing',
      ]),
    );
  });
});

describe('published SEO column registry', () => {
  const approvedKeywords = new Map([
    ['corporate-website-cost', '기업 홈페이지 제작 비용'],
    ['website-agency-selection', '웹사이트 제작 잘하는 업체 고르는 법'],
    ['website-production-timeline', '홈페이지 제작 기간'],
    ['website-quote-comparison', '홈페이지 제작 견적서'],
    ['renewal-vs-rebuild', '신규 제작 리뉴얼 차이'],
    ['website-renewal-cost', '홈페이지 리뉴얼 비용'],
    ['website-renewal-seo', '홈페이지 리뉴얼 SEO'],
    ['b2b-website-structure', 'B2B 홈페이지 구성'],
    ['manufacturing-website-pages', '제조업 홈페이지 제작'],
    ['logistics-multilingual-website', '물류 회사 홈페이지 제작'],
    ['corporate-website-cms', '기업 홈페이지 CMS'],
    ['corporate-website-seo-checklist', '기업 홈페이지 SEO'],
    ['responsive-website', '반응형 홈페이지 제작'],
    ['website-maintenance', '홈페이지 유지보수'],
    ['hospital-website', '병원 홈페이지 제작'],
    ['wordpress-vs-custom', '워드프레스 홈페이지 제작'],
    ['website-renewal-timing', '홈페이지 리뉴얼 시기'],
    ['government-website-accessibility', '공공기관 홈페이지 제작'],
    // 2026-11-11 추가 14편 (columnPosts-2026-11.ts)
    ['website-preparation-checklist', '홈페이지 제작 준비물'],
    ['domain-hosting-ssl-basics', '홈페이지 도메인 호스팅'],
    ['website-contract-checklist', '홈페이지 제작 계약서'],
    ['naver-google-search-registration', '홈페이지 네이버 검색 등록'],
    ['ai-search-aeo-geo-website', 'AI 검색 최적화'],
    ['website-speed-core-web-vitals', '홈페이지 속도 개선'],
    ['inquiry-form-conversion', '홈페이지 문의 전환율'],
    ['website-builder-vs-custom', '홈페이지 빌더 맞춤 제작 비교'],
    ['website-security-basics', '홈페이지 보안'],
    ['website-privacy-policy-form', '홈페이지 개인정보 처리방침'],
    ['landing-page-vs-website', '랜딩페이지 홈페이지 차이'],
    ['business-automation-program', '업무 자동화 프로그램 개발'],
    ['website-agency-handover', '홈페이지 업체 변경'],
    ['ga4-inquiry-tracking', '홈페이지 GA4 설정'],
    // 2026-11-22 추가 12편 (columnPosts-2026-11-22.ts)
    ['website-renewal-process', '홈페이지 리뉴얼 절차'],
    ['website-rfp-writing', '홈페이지 제작 제안요청서'],
    ['website-renewal-failures', '홈페이지 리뉴얼 실패'],
    ['website-content-migration', '홈페이지 데이터 이전'],
    ['website-maintenance-cost', '홈페이지 유지보수 비용'],
    ['website-maintenance-contract', '홈페이지 유지보수 계약'],
    ['website-monthly-checklist', '홈페이지 정기 점검'],
    ['website-backup-recovery', '홈페이지 백업'],
    ['website-down-emergency', '홈페이지 접속 오류'],
    ['association-website', '협회 홈페이지 제작'],
    ['website-agency-freelancer-platform', '홈페이지 제작 프리랜서 에이전시 비교'],
    ['website-launch-checklist', '홈페이지 오픈 체크리스트'],
    // 2026-11-22 추가 업종별 12편 (columnPosts-2026-11-industry.ts)
    ['oriental-clinic-website', '한의원 홈페이지 제작'],
    ['law-firm-website', '법률사무소 홈페이지 제작'],
    ['tax-accounting-website', '세무사 홈페이지 제작'],
    ['academy-website', '학원 홈페이지 제작'],
    ['food-company-website', '식품 회사 홈페이지 제작'],
    ['construction-interior-website', '인테리어 홈페이지 제작'],
    ['startup-website', '스타트업 홈페이지 제작'],
    ['franchise-website', '프랜차이즈 홈페이지 제작'],
    ['studycafe-website', '스터디카페 홈페이지 제작'],
    ['marketing-agency-website', '마케팅 대행사 홈페이지 제작'],
    ['video-production-website', '영상 제작사 홈페이지 제작'],
    ['product-brand-website', '브랜드 홈페이지 제작'],
    // 2026-11-23 추가 제작 준비·운영 가이드 12편 (columnPosts-2026-11-23.ts)
    ['website-design-draft', '홈페이지 디자인 시안'],
    ['website-copywriting', '홈페이지 원고 작성'],
    ['website-image-license', '홈페이지 이미지 저작권'],
    ['website-warranty-vs-maintenance', '홈페이지 하자보수'],
    ['website-main-page-structure', '홈페이지 메인 페이지 구성'],
    ['website-menu-structure', '홈페이지 메뉴 구성'],
    ['company-about-page', '회사소개 페이지'],
    ['company-domain-email', '회사 도메인 메일'],
    ['multilingual-website', '다국어 홈페이지 제작'],
    ['website-first-consultation', '홈페이지 제작 상담'],
    ['website-production-process', '홈페이지 제작 과정'],
    ['do-i-need-a-website', '홈페이지 필요성'],
    // 2026-11-23 추가 '웹사이트' 검색어 5편 (columnPosts-2026-11-23-website.ts)
    ['website-creation-guide', '웹사이트 제작'],
    ['corporate-website-types', '기업 웹사이트 제작'],
    ['medical-website-agency', '병원 웹사이트 제작'],
    ['web-agency-guide', '웹에이전시'],
    ['homepage-vs-website', '홈페이지 웹사이트 차이'],
    // 2026-12-07 추가 5편 (columnPosts-2026-12-07.ts) — 삼륭물산 리뉴얼 사례 글은 2026-12-15 사용자 지시로 내림(4편)
    ['website-renewal-traffic-drop', '홈페이지 리뉴얼 후 검색 유입 감소'],
    ['manufacturing-pdf-catalog', '제조업 홈페이지 제품 카탈로그 PDF'],
    ['website-server-move-email', '홈페이지 서버 이전 회사 메일'],
    ['website-renewal-inquiry-measurement', '홈페이지 리뉴얼 성과 측정'],
    // 2026-12-15 추가 3편 (columnPosts-2026-12-15.ts) — 업체 선택·리뉴얼 결재
    ['corporate-website-case-studies', '기업 웹사이트 제작 사례'],
    ['website-renewal-plan-template', '웹사이트 리뉴얼 기획안'],
    ['website-proposal-comparison', '웹사이트 제작 제안서 비교'],
    // 2026-12-16 추가 2편 (columnPosts-2026-12-16.ts) — 경쟁 검색어 비교
    ['manufacturing-website-agency', '제조업 홈페이지 제작 업체'],
    ['website-renewal-case-studies', '웹사이트 리뉴얼 사례'],
  ]);

  it('publishes exactly the approved keyword articles', () => {
    expect(columnPosts).toHaveLength(approvedKeywords.size);
    expect(new Map(columnPosts.map((post) => [post.slug, post.primaryKeyword]))).toEqual(
      approvedKeywords,
    );
  });

  it('passes the complete content contract', () => {
    expect(validateColumnPosts(columnPosts)).toEqual([]);
  });
});
