#!/usr/bin/env node
// 운영 레이어 압축 — src/site/layer/{ws-forms.js, ws-media.js, ws-site.css} → public/site/ (같은 이름).
//
//   node scripts/build-layer.mjs        (pnpm build:layer — pnpm build가 먼저 돌린다)
//
// ws-forms.js·ws-site.css는 모든 페이지 HTML에 그대로 들어간다(render.ts가 public/site에서 읽어 인라인).
// 원본에는 작업 메모(주석)가 길게 있어, 내보낼 때는 압축본을 쓴다 — HTML이 가벼워지고 메모가 페이지 소스에 실리지 않는다.
// 고친 뒤에는 이 스크립트를 돌려 public/site를 같이 커밋한다(layer.test.ts가 최신인지 검사).
// 개발 서버(pnpm dev)는 원본을 바로 읽으므로 다시 돌리거나 서버를 재시작하지 않아도 된다.
import fs from 'node:fs';
import path from 'node:path';
import { transformSync } from 'esbuild';
import { transform } from 'lightningcss';

const ROOT = path.resolve(path.dirname(decodeURIComponent(new URL(import.meta.url).pathname)), '..');
export const LAYER_DIR = path.join(ROOT, 'src/site/layer');
export const OUT_DIR = path.join(ROOT, 'public/site');
export const LAYER_FILES = ['ws-forms.js', 'ws-media.js', 'ws-site.css'];

export function minifyLayer(file, source) {
  if (file.endsWith('.css')) {
    return transform({ filename: file, code: Buffer.from(source), minify: true }).code.toString();
  }
  return transformSync(source, { minify: true, target: 'es2019', charset: 'utf8', legalComments: 'none' }).code.trim();
}

export function buildLayer() {
  for (const file of LAYER_FILES) {
    const out = minifyLayer(file, fs.readFileSync(path.join(LAYER_DIR, file), 'utf8'));
    fs.writeFileSync(path.join(OUT_DIR, file), out);
    console.log(`[layer] ${file} → public/site (${out.length.toLocaleString()}자)`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === decodeURIComponent(new URL(import.meta.url).pathname)) buildLayer();
