import { NextResponse, type NextRequest } from 'next/server'
import { GATE_COOKIE, gateToken, isPublicPath } from './lib/site-gate'

// Friends' instance: shared-password gate (see src/lib/site-gate.ts).
export async function proxy(request: NextRequest) {
  const password = process.env.SITE_PASSWORD
  if (!password) return NextResponse.next()

  const { pathname, search } = request.nextUrl
  if (isPublicPath(pathname)) return NextResponse.next()

  const cookie = request.cookies.get(GATE_COOKIE)?.value
  if (cookie && cookie === (await gateToken(password))) {
    return NextResponse.next()
  }

  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Password required' }, { status: 401 })
  }
  const url = request.nextUrl.clone()
  url.pathname = '/unlock'
  url.search = `?next=${encodeURIComponent(pathname + search)}`
  return NextResponse.redirect(url)
}

export const config = {
  // Skip build assets, images and icon files; everything else is gated.
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|logo|android-chrome|.*\\.(?:png|svg|ico|webp|jpg|jpeg|gif|woff2?)$).*)',
  ],
}
