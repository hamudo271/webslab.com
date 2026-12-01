import { describe, expect, it } from 'vitest';
import { isSafeImageUrl, sanitizePostHtml } from './sanitize-post';

describe('sanitizePostHtml', () => {
  it('에디터가 만드는 일반 본문은 그대로 둔다', () => {
    const html =
      '<h2>제목</h2><p>본문 <strong>강조</strong> <a href="https://webslab.co.kr/service">링크</a></p><ul><li>하나</li></ul><img src="https://res.cloudinary.com/x/a.webp" alt="그림" class="rounded-lg">';
    expect(sanitizePostHtml(html).replace(/ \/>/g, '>')).toBe(html); // <img />·<img>는 같은 뜻
  });
  it('스크립트·이벤트 속성·javascript: 링크는 지운다', () => {
    const out = sanitizePostHtml(
      '<p onclick="alert(1)">a</p><script>alert(1)</script><a href="javascript:alert(1)">x</a><img src="x" onerror="alert(1)"><iframe src="https://evil.example"></iframe><style>body{}</style>',
    );
    expect(out).not.toMatch(/script|onclick|onerror|javascript:|iframe|<style/i);
  });
  it('새 창 링크에는 noopener를 붙인다', () => {
    expect(sanitizePostHtml('<a href="https://a.kr" target="_blank">a</a>')).toContain('rel="noopener noreferrer"');
  });
});

describe('isSafeImageUrl', () => {
  it('https 절대 주소와 사이트 안 경로만 허용', () => {
    expect(isSafeImageUrl('https://res.cloudinary.com/a.png')).toBe(true);
    expect(isSafeImageUrl('/images/column/a.png')).toBe(true);
    expect(isSafeImageUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeImageUrl('http://insecure.example/a.png')).toBe(false);
    expect(isSafeImageUrl('//evil.example/a.png')).toBe(false);
  });
});
