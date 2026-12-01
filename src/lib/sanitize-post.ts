import sanitizeHtml from 'sanitize-html';

/**
 * 관리자(CMS)에서 저장한 칼럼 본문 HTML을 공개 페이지에 내보내기 전에 거른다.
 * 관리자 세션이나 자동 발행 키(ADMIN_API_KEY)가 새더라도 공개 사이트에 스크립트를 심지 못하게 하는 마지막 방어선.
 * 에디터(Tiptap StarterKit + Image + Link)가 만드는 태그만 남기고, 링크·이미지 주소는 http(s)·mailto·tel만 받는다.
 */
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'p', 'br', 'hr', 'h2', 'h3', 'h4', 'h5', 'h6',
    'strong', 'b', 'em', 'i', 'u', 's', 'del', 'mark', 'sub', 'sup', 'code', 'pre', 'blockquote', 'span', 'div',
    'ul', 'ol', 'li', 'a', 'img', 'figure', 'figcaption',
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
    th: ['colspan', 'rowspan', 'scope'],
    td: ['colspan', 'rowspan'],
    ol: ['start'],
    '*': ['class'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['http', 'https'] },
  allowProtocolRelative: false,
  // 새 창 링크는 원래 창을 조작하지 못하게(reverse tabnabbing)
  transformTags: {
    a: (tagName, attribs) =>
      attribs.target === '_blank'
        ? { tagName, attribs: { ...attribs, rel: 'noopener noreferrer' } }
        : { tagName, attribs },
  },
};

export function sanitizePostHtml(html: string): string {
  return sanitizeHtml(html ?? '', OPTIONS);
}

/** 썸네일·커버 주소 — https 절대 주소나 사이트 안 경로만 받는다(javascript: 등 차단). */
export function isSafeImageUrl(url: string): boolean {
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}
