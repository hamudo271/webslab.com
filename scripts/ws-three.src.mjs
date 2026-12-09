// 홈의 three.js 배경 두 개를 한 파일로 묶는 입구(three를 두 번 싣지 않게) — pnpm build:globe
// 결과: 웹스랩 리뉴얼본/assets/webslab/philosophy-globe-v2.js (전역 WSPhiloGlobe.mount · WSPhiloGlobe.createWebsBackground)
export { mount } from './philosophy-globe.src.mjs';
export { createWebsBackground } from './numbers-bg.src.mjs';
