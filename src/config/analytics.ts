const PLACEHOLDER_PATTERNS = [
  'XXXXXXX',
  'XXXXXXXXXX',
  'replace_me',
  '0000000',
  'xxxxxxxxxxxxxxxx',
  'xxxxxxxxxx',
];

function isReal(value: string | undefined): boolean {
  if (!value || value.trim() === '') return false;
  return !PLACEHOLDER_PATTERNS.some((p) => value.includes(p));
}

export const analytics = {
  gtm: {
    id: process.env.NEXT_PUBLIC_GTM_ID ?? '',
    enabled: isReal(process.env.NEXT_PUBLIC_GTM_ID),
  },
  ga4: {
    // 측정 ID는 페이지 소스에 노출되는 공개값 — verification과 동일하게 기본값 폴백
    // (NEXT_PUBLIC_*는 빌드타임 주입이라 env 누락 시 조용히 꺼지는 사고 방지)
    id: process.env.NEXT_PUBLIC_GA4_ID ?? 'G-3F8G2GDF23',
    enabled: isReal(process.env.NEXT_PUBLIC_GA4_ID ?? 'G-3F8G2GDF23'),
  },
  naver: {
    // 네이버 애널리틱스 사이트 ID(2026-12-07 hamudo271 계정에 '웹스랩'으로 등록) — 페이지 소스에 노출되는 공개값이라 GA4처럼 기본값 폴백
    // env가 비었거나 자리표시자(xxxxxxxxxx 등)여도 등록된 ID로 켠다
    id: isReal(process.env.NEXT_PUBLIC_NAVER_ANALYTICS_ID) ? (process.env.NEXT_PUBLIC_NAVER_ANALYTICS_ID as string) : '8ec51dc0a9c0f8',
    enabled: true,
  },
  clarity: {
    id: process.env.NEXT_PUBLIC_CLARITY_ID ?? '',
    enabled: isReal(process.env.NEXT_PUBLIC_CLARITY_ID),
  },
  hotjar: {
    id: process.env.NEXT_PUBLIC_HOTJAR_ID ?? '',
    enabled: isReal(process.env.NEXT_PUBLIC_HOTJAR_ID),
  },
  channelIO: {
    key: process.env.NEXT_PUBLIC_CHANNEL_IO_KEY ?? '',
    enabled: isReal(process.env.NEXT_PUBLIC_CHANNEL_IO_KEY),
  },
  mixpanel: {
    token: process.env.NEXT_PUBLIC_MIXPANEL_TOKEN ?? '',
    enabled: isReal(process.env.NEXT_PUBLIC_MIXPANEL_TOKEN),
  },
  metaPixel: {
    id: process.env.NEXT_PUBLIC_META_PIXEL_ID ?? '',
    enabled: isReal(process.env.NEXT_PUBLIC_META_PIXEL_ID),
  },
  kakaoPixel: {
    id: process.env.NEXT_PUBLIC_KAKAO_PIXEL_ID ?? '',
    enabled: isReal(process.env.NEXT_PUBLIC_KAKAO_PIXEL_ID),
  },
  // 소유확인 코드는 공개값 — env가 비었거나 자리표시자(replace_me 등)면 등록된 실제 코드로 폴백
  verification: {
    naver: isReal(process.env.NEXT_PUBLIC_NAVER_SITE_VERIFICATION)
      ? (process.env.NEXT_PUBLIC_NAVER_SITE_VERIFICATION as string)
      : 'f0d0c06df7f3c48789a39547b8fab344848e1de9',
    google: isReal(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION)
      ? (process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION as string)
      : '_ugyViTZzexJlVfe73g-ZrkAepJBh0X_1QPIJiuH95c',
  },
} as const;
