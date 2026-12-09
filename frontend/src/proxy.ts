
import { NextRequest, NextResponse } from 'next/server';

export function proxy(request: NextRequest) {
  const token = request.cookies.get('access_token')?.value;

  const pathname = request.nextUrl.pathname;

  const isAuthPage =
    pathname === '/login' ||
    pathname === '/register';

  // Belum punya cookie sesi
  if (!token && !isAuthPage) {
    const loginUrl = new URL('/login', request.url);

    loginUrl.searchParams.set(
      'next',
      pathname + request.nextUrl.search
    );

    return NextResponse.redirect(loginUrl);
  }

  // Sudah punya cookie, tidak perlu kembali ke login
  if (token && pathname === '/login') {
    return NextResponse.redirect(
      new URL('/', request.url)
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)',
  ],
};
