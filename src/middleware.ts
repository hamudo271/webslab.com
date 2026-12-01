import { NextResponse, type NextRequest } from 'next/server';
import { ADMIN_COOKIE, verifyAdminToken, verifyApiKey } from '@/lib/admin-auth';
import { isSameSiteOrigin } from '@/lib/spam-guard';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// /admin·/api/admin 전체 보호. 로그인 화면/로그인 API만 공개.
// /api/admin/* 은 로그인 쿠키 대신 글 올리기 전용 키(ADMIN_API_KEY, Bearer)도 받는다.
// /_next/image(이미지 최적화)는 쓰지 않으므로 막는다 — 2026-12 Next.js 이미지 최적화 원격 코드 실행·DoS 취약점 표면 제거.
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith('/_next/image')) {
    return new NextResponse(null, { status: 404 });
  }

  // 쿠키로 인증하는 관리자 요청 중 데이터를 바꾸는 것(POST·PUT·DELETE)은 우리 사이트에서 보낸 것만 받는다(CSRF 방어).
  // 글 올리기 전용 키(Bearer)는 쿠키가 아니라 이 검사 대상이 아니다.
  const isAdminApi = pathname.startsWith('/api/admin/');
  const usesApiKey = isAdminApi && verifyApiKey(req.headers.get('authorization'));
  if (isAdminApi && !usesApiKey && !SAFE_METHODS.has(req.method)) {
    if (!isSameSiteOrigin(req.headers.get('origin'), req.headers.get('host'))) {
      return NextResponse.json({ error: '허용되지 않은 요청입니다.' }, { status: 403 });
    }
  }

  if (pathname === '/api/admin/login') return NextResponse.next();
  if (usesApiKey) return NextResponse.next();

  const token = req.cookies.get(ADMIN_COOKIE)?.value;
  const authed = token ? await verifyAdminToken(token) : false;

  if (pathname === '/admin/login') {
    if (authed) return NextResponse.redirect(new URL('/admin/posts', req.url));
    return NextResponse.next();
  }

  if (authed) return NextResponse.next();

  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  }
  return NextResponse.redirect(new URL('/admin/login', req.url));
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*', '/_next/image'],
};
