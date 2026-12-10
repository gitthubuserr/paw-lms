import { NextRequest, NextResponse } from 'next/server';

/**
 * Lapisan awal untuk pengalaman pengguna.
 * Pemeriksaan token yang sebenarnya tetap dilakukan oleh backend.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isPublicRoute = pathname === '/login' || pathname === '/register';

  if (isPublicRoute) {
    return NextResponse.next();
  }

  const hasSession = request.cookies.has('access_token');

  if (!hasSession) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    const nextPath = `${pathname}${search}`;
    url.search =
      nextPath && nextPath !== '/'
        ? `?next=${encodeURIComponent(nextPath)}`
        : '';

    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!api|uploads|_next/static|_next/image|favicon.ico|.*\\..*).*)',
  ],
};