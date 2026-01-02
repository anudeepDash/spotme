import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
    const path = request.nextUrl.pathname;

    // Define protected routes
    const isProtectedRoute = path.startsWith('/spot-me') || path.startsWith('/admin');

    // Check for auth token
    const token = request.cookies.get('auth-token')?.value;

    if (isProtectedRoute && !token) {
        return NextResponse.redirect(new URL('/login', request.url));
    }

    // Optional: Redirect /login to /spot-me if already authenticated
    if (path === '/login' && token) {
        return NextResponse.redirect(new URL('/spot-me', request.url));
    }

    return NextResponse.next();
}

export const config = {
    matcher: ['/spot-me/:path*', '/admin/:path*', '/login'],
};
