// 리뉴얼 정적 페이지 목록 — 경로 ↔ 원본 HTML ↔ 페이지별 SEO 정보.
// 원본 HTML은 scripts/sync-renewal.mjs가 작업 폴더에서 복사한다. 새 페이지가 생기면 여기와 라우트를 추가.

import { COMMERCIAL_METADATA } from '@/lib/seo-policy';
import { extractFaqs } from '@/lib/site-html';
import { caseStudyJsonLd, faqPageJsonLd, itemListJsonLd, serviceJsonLd } from '@/lib/jsonld';
import { portfolios } from '@/data/portfolios';
import { notices } from '@/data/notices';

import home from './pages/home.html';
import service from './pages/service.html';
import serviceRenewal from './pages/service--website-renewal.html';
import program from './pages/program.html';
import portfolio from './pages/portfolio.html';
import portfolioRoland from './pages/portfolio--roland-korea.html';
import portfolioByeolha from './pages/portfolio--byeolha-studycafe.html';
import portfolioUniverlab from './pages/portfolio--univerlab-media.html';
import portfolioBlueOcean from './pages/portfolio--blue-ocean-guardians.html';
import portfolioDcd from './pages/portfolio--dcd-company.html';
import portfolioFirstMcn from './pages/portfolio--thefirstmcn.html';
import portfolioReyou from './pages/portfolio--reyourclinic.html';
import portfolioApkoc from './pages/portfolio--apkocdesign.html';
import portfolioHaeunNuri from './pages/portfolio--haeun-nuri.html';
import portfolioDrPlanners from './pages/portfolio--dr-planners.html';
import portfolio612 from './pages/portfolio--612-academy.html';
import portfolioHwangchil from './pages/portfolio--hwangchil-korea.html';
import portfolioSamryoong from './pages/portfolio--samryoong.html';
import portfolioSuccessInside from './pages/portfolio--success-inside.html';
import portfolioKordc from './pages/portfolio--kordc.html';
import portfolioNeoV from './pages/portfolio--neo-v.html';
import portfolioYssave from './pages/portfolio--yssave-dental.html';
import portfolioMalgunmiso from './pages/portfolio--malgunmiso.html';
import portfolioHappylight from './pages/portfolio--happylight.html';
import column from './pages/column.html';
import contact from './pages/contact.html';
import faq from './pages/faq.html';
import notice from './pages/notice.html';
import maintenance from './pages/maintenance.html';
import maintenancePricing from './pages/maintenance--pricing.html';
import careers from './pages/careers.html';
import diagnosis from './pages/diagnosis.html';

export type Crumb = { name: string; path: string };

export type SitePage = {
  path: string;
  html: string;
  /** 브레드크럼·WebPage name */
  name: string;
  /** 원본 <title> 대신 쓸 검색 제목(원본이 너무 짧을 때) */
  title?: string;
  /** 홈과 자기 자신 사이의 상위 경로 */
  parents?: Crumb[];
  /** 원본 meta description 대신 쓸 설명(원본이 시안 문구일 때) */
  description?: string;
  /** 기본 공유 이미지 대신 쓸 이미지(사이트 경로) */
  ogImage?: string;
  /** WebPage보다 구체적인 스키마 타입(회사소개·문의·목록) */
  pageType?: 'AboutPage' | 'ContactPage' | 'CollectionPage';
  /** WebPage dateModified — 없으면 seo-policy STATIC_PAGE_DATES */
  modified?: string;
  extraJsonLd?: (raw: string) => object[];
};

const AREA = '대한민국';

const latestNoticeDate = notices.map((n) => n.date).sort().at(-1);

const caseHtml: Record<string, string> = {
  'roland-korea': portfolioRoland,
  'byeolha-studycafe': portfolioByeolha,
  'univerlab-media': portfolioUniverlab,
  'blue-ocean-guardians': portfolioBlueOcean,
  'dcd-company': portfolioDcd,
  thefirstmcn: portfolioFirstMcn,
  reyourclinic: portfolioReyou,
  apkocdesign: portfolioApkoc,
  'haeun-nuri': portfolioHaeunNuri,
  'dr-planners': portfolioDrPlanners,
  '612-academy': portfolio612,
  'hwangchil-korea': portfolioHwangchil,
  samryoong: portfolioSamryoong,
  'success-inside': portfolioSuccessInside,
  kordc: portfolioKordc,
  'neo-v': portfolioNeoV,
  'yssave-dental': portfolioYssave,
  malgunmiso: portfolioMalgunmiso,
  happylight: portfolioHappylight,
};

// 숨긴 사례(portfolios.ts hidden)는 상세 페이지도 열지 않는다(404)
export const CASE_SLUGS = Object.keys(caseHtml).filter((slug) => portfolios.some((p) => p.slug === slug));

export const SITE_PAGES: SitePage[] = [
  {
    path: '/',
    html: home,
    name: '홈',
    // 브랜드명 + 본문 h1(홈페이지·웹사이트 제작·리뉴얼·유지보수)과 같은 말 — '웹사이트'로 찾는 사람도 있어 두 말을 함께 쓴다
    title: '웹스랩 | 기업 홈페이지·웹사이트 제작·리뉴얼·유지보수',
    description: COMMERCIAL_METADATA['/'].description,
  },
  {
    path: '/service',
    html: service,
    name: '서비스',
    title: '홈페이지·웹사이트 제작 서비스 — 신규 제작·리뉴얼 | 웹스랩',
    extraJsonLd: () => [
      serviceJsonLd({
        name: '기업 홈페이지 제작·리뉴얼',
        alternateName: '기업 웹사이트 제작·리뉴얼',
        description: COMMERCIAL_METADATA['/service'].description,
        serviceType: '홈페이지 제작',
        areaServed: AREA,
      }),
    ],
  },
  {
    path: '/service/website-renewal',
    html: serviceRenewal,
    name: '홈페이지 리뉴얼',
    parents: [{ name: '서비스', path: '/service' }],
    title: `${COMMERCIAL_METADATA['/service/website-renewal'].title} | 웹스랩`,
    description: COMMERCIAL_METADATA['/service/website-renewal'].description,
    // 본문과 같은 내용만: 서비스(리뉴얼) + 화면에 보이는 질문·답(FAQPage)
    extraJsonLd: (raw) => {
      const faqs = extractFaqs(raw);
      return [
        serviceJsonLd({
          name: '기업 홈페이지 리뉴얼',
          alternateName: '기업 웹사이트 리뉴얼',
          description:
            '이미 운영 중인 기업 홈페이지(웹사이트)의 디자인, 정보 구조, 관리자 기능을 다시 설계합니다. 유지할 주소와 옮길 콘텐츠를 먼저 정리하고, 바뀌는 주소는 새 주소로 301 이동되게 합니다.',
          serviceType: '홈페이지 리뉴얼',
          areaServed: AREA,
        }),
        ...(faqs.length ? [faqPageJsonLd(faqs)] : []),
      ];
    },
  },
  {
    path: '/program',
    html: program,
    name: '프로그램 개발',
    extraJsonLd: () => [
      serviceJsonLd({
        name: '프로그램 개발·업무 자동화',
        description: '엑셀·웹·메신저·문서 업무를 자동화하는 맞춤 프로그램을 개발합니다.',
        serviceType: '업무 자동화 프로그램 개발',
        areaServed: AREA,
      }),
    ],
  },
  {
    path: '/portfolio',
    html: portfolio,
    name: '제작사례',
    title: `${COMMERCIAL_METADATA['/portfolio'].title} | 웹스랩`,
    description: COMMERCIAL_METADATA['/portfolio'].description,
    pageType: 'CollectionPage',
    extraJsonLd: () => [
      itemListJsonLd(
        CASE_SLUGS.flatMap((slug) => {
          const p = portfolios.find((x) => x.slug === slug);
          return p ? [{ name: p.title, path: `/portfolio/${slug}` }] : [];
        }),
      ),
    ],
  },
  ...CASE_SLUGS.map((slug) => {
    const p = portfolios.find((x) => x.slug === slug);
    return {
      path: `/portfolio/${slug}`,
      html: caseHtml[slug],
      name: p?.client ?? slug,
      parents: [{ name: '제작사례', path: '/portfolio' }],
      ogImage: p?.cover,
      modified: p?.modifiedAt,
      extraJsonLd: () =>
        p
          ? [
              caseStudyJsonLd({
                path: `/portfolio/${slug}`,
                name: p.title,
                description: p.description,
                image: p.cover,
                year: p.year,
                client: p.client,
                siteUrl: p.url,
                keywords: p.services,
                collaboration: p.category === '협업' || p.category === '부분참여',
              }),
            ]
          : [],
    };
  }),
  {
    path: '/column',
    html: column,
    name: '전문 칼럼',
    title: '가이드센터 — 홈페이지·웹사이트 제작·리뉴얼 칼럼 | 웹스랩',
    pageType: 'CollectionPage',
  },
  {
    path: '/contact',
    html: contact,
    name: '문의하기',
    title: '견적 문의 — 홈페이지·웹사이트 제작·리뉴얼 | 웹스랩',
    pageType: 'ContactPage',
    description:
      '홈페이지·웹사이트 제작·리뉴얼 견적 문의. 현재 상황과 목표를 알려주시면 필요한 범위를 1영업일 안에 정리해 회신드립니다. 계약 전 메인 시안은 무료입니다.',
  },
  {
    path: '/faq',
    html: faq,
    name: '자주묻는질문',
    title: '자주묻는질문 — 홈페이지 제작 비용·기간·유지보수 | 웹스랩',
    description:
      '홈페이지 제작 비용과 기간, 계약 전 무료 시안, 시안 수정 횟수, 원고·사진 준비, 검색 등록, 유지보수까지 웹스랩에 자주 묻는 질문과 답을 분류별로 모았습니다.',
    extraJsonLd: (raw) => {
      const faqs = extractFaqs(raw);
      return faqs.length ? [faqPageJsonLd(faqs)] : [];
    },
  },
  {
    path: '/notice',
    html: notice,
    name: '공지사항',
    title: '공지사항 — 웹스랩 소식과 운영 안내 | 웹스랩',
    pageType: 'CollectionPage',
    description: '웹스랩의 새 소식과 운영 안내를 전합니다. 문의·상담 방법, 계약 전 무료 시안, 무상 하자보수, 새 제작 사례와 가이드 소식을 확인하세요.',
    // 목록은 data/notices.ts로 채우므로(원본 HTML은 빈 틀) 수정일도 가장 최근 글을 따른다
    modified: latestNoticeDate,
  },
  {
    path: '/maintenance',
    html: maintenance,
    name: '유지보수 신청',
    title: '유지보수 — 홈페이지·웹사이트 점검·백업·수정 | 웹스랩',
    extraJsonLd: () => [
      serviceJsonLd({
        name: '홈페이지 유지보수',
        alternateName: '웹사이트 유지보수',
        description: '홈페이지(웹사이트)의 정기 점검·보안 패치, 월간 백업, 콘텐츠 수정·성능 개선까지 필요한 유지보수만 골라 맡길 수 있습니다.',
        serviceType: '홈페이지 유지보수',
        areaServed: AREA,
      }),
    ],
  },
  {
    path: '/maintenance/pricing',
    html: maintenancePricing,
    name: '유지보수 비용 안내',
    parents: [{ name: '유지보수 신청', path: '/maintenance' }],
  },
  { path: '/careers', html: careers, name: '채용', title: '채용 — 웹 디자이너·퍼블리셔·개발자·기획 | 웹스랩' },
  {
    // 무료 진단(2026-12-08) — 신청 폼만 받고 웹스랩이 직접 살펴본 뒤 1영업일 안에 개선점 3가지를 회신한다.
    // 자동 점검이 아니므로 구조화 데이터도 화면의 질문·답(FAQPage)만 낸다.
    path: '/diagnosis',
    html: diagnosis,
    name: '홈페이지 무료 진단',
    title: '홈페이지 무료 진단 — 개선점 3가지 회신 | 웹스랩',
    description:
      '홈페이지(웹사이트) 주소만 남기면 웹스랩이 직접 살펴보고 검색 노출·AI 검색·모바일·속도·문의 동선 중 바로 고칠 수 있는 개선점 3가지를 1영업일 안에 무료로 보내 드립니다.',
    extraJsonLd: (raw) => {
      const faqs = extractFaqs(raw);
      return faqs.length ? [faqPageJsonLd(faqs)] : [];
    },
  },
];

export function getSitePage(path: string): SitePage {
  const page = SITE_PAGES.find((p) => p.path === path);
  if (!page) throw new Error(`등록되지 않은 리뉴얼 페이지: ${path}`);
  return page;
}

/** 칼럼 상세·약관처럼 리뉴얼 헤더/푸터만 빌려 쓰는 페이지의 셸 (서브페이지 헤더 상태) */
export const SHELL_HTML = column;
