import { NextRequest, NextResponse } from 'next/server';

/**
 * Lapisan awal untuk pengalaman pengguna.
 * Pemeriksaan token yang sebenarnya tetap dilakukan oleh backend.
 */
export function proxy(request: NextRequest) {
  const hasSession = request.cookies.has('access_token');

  if (!hasSession) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = `?next=${encodeURIComponent(request.nextUrl.pathname)}`;

    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/profile/:path*'],
};