// 칼럼 목록 맨 위 '상황별 추천 가이드'(2026-12-15) — 어디서부터 읽을지 고르는 묶음.
// 묶음마다 입문 글 → 판단에 필요한 글 → 실제 사례·양식 글 순서. 글 제목은 칼럼 데이터에서 가져온다(여기에는 주소만).
// 같은 날 2차: '제작사를 고르는 중'·'기존 사이트를 바꾸는 중'을 맨 앞에 두었다(업체 선택·리뉴얼 검색어 집중).
// 슬러그가 실제 칼럼에 있는지는 column.test.ts가 검사한다.

export type ColumnGuide = {
  /** 독자가 찾는 답(질문) */
  question: string;
  /** 한 줄 설명 */
  note: string;
  slugs: string[];
};

export const columnGuides: ColumnGuide[] = [
  {
    question: '제작사를 고르는 중이라면?',
    note: '업체 고르는 기준 → 실제 사례 보는 법 → 제안서 비교',
    slugs: ['website-agency-selection', 'corporate-website-case-studies', 'website-proposal-comparison'],
  },
  {
    question: '기존 사이트를 바꾸는 중이라면?',
    note: '리뉴얼 순서 → 내부 결재용 기획안 → 오픈 뒤 유입 진단',
    slugs: ['website-renewal-process', 'website-renewal-plan-template', 'website-renewal-traffic-drop'],
  },
  {
    question: '처음 만들려면 비용이 얼마나 들까?',
    note: '견적이 달라지는 이유와 우리 회사가 어느 범위인지부터',
    slugs: ['corporate-website-cost', 'website-quote-comparison'],
  },
  {
    question: '제조업 제품과 기술자료는 어떻게 보여줄까?',
    note: '제품 페이지 구성 → PDF 카탈로그 옮기기 → 맡길 업체 고르기',
    slugs: ['manufacturing-website-pages', 'manufacturing-pdf-catalog', 'manufacturing-website-agency'],
  },
];
