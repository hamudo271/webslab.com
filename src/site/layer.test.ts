// @vitest-environment node
// 운영 레이어(src/site/layer → public/site 압축본)가 최신인지 — 원본을 고치고 pnpm build:layer를 잊으면 여기서 걸린다.
// (배포 빌드는 pnpm build가 다시 만들지만, 커밋된 사본이 어긋나 있으면 로컬 프로덕션 실행·리뷰가 헷갈린다)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('운영 레이어 압축본', () => {
  it('public/site가 src/site/layer 원본과 맞는다 — 고친 뒤 pnpm build:layer', async () => {
    const mod = await import(/* @vite-ignore */ pathToFileURL(path.join(process.cwd(), 'scripts/build-layer.mjs')).href);
    expect(mod.LAYER_FILES.length).toBeGreaterThan(0);
    for (const file of mod.LAYER_FILES as string[]) {
      const src = fs.readFileSync(path.join(mod.LAYER_DIR, file), 'utf8');
      expect(fs.readFileSync(path.join(mod.OUT_DIR, file), 'utf8'), file).toBe(mod.minifyLayer(file, src));
    }
  });

  it('압축본에 작업 메모(주석)와 태그를 닫는 글자가 없다(HTML에 그대로 넣는다)', () => {
    for (const file of ['ws-forms.js', 'ws-site.css']) {
      const out = fs.readFileSync(path.join(process.cwd(), 'public/site', file), 'utf8');
      expect(out, file).not.toMatch(/<\/(?:script|style)/i);
      expect(out, file).not.toMatch(/\/\*[\s\S]*?\*\//);
    }
  });
});
