// 칼럼 목록 맨 위 '상황별 추천 가이드'(2026-12-15) — 83편 가운데 어디서부터 읽을지 고르는 세 묶음.
// 묶음마다 입문 글 → 판단에 필요한 글 → 실제 사례·측정 글 순서. 글 제목은 칼럼 데이터에서 가져온다(여기에는 주소만).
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
    question: '처음 만들려면 비용이 얼마나 들까?',
    note: '견적이 달라지는 이유와 우리 회사가 어느 범위인지부터',
    slugs: ['corporate-website-cost', 'website-quote-comparison'],
  },
  {
    question: '홈페이지를 바꾸면 검색 유입은 어떻게 될까?',
    note: '리뉴얼 전 준비, 실제 주소 유지 사례, 오픈 뒤 진단 순서',
    slugs: ['website-renewal-seo', 'manufacturing-website-renewal-case', 'website-renewal-traffic-drop'],
  },
  {
    question: '제조업 제품과 기술자료는 어떻게 보여줄까?',
    note: '제품 페이지 구성과 PDF 카탈로그를 웹 페이지로 옮기는 법',
    slugs: ['manufacturing-website-pages', 'manufacturing-pdf-catalog'],
  },
];
