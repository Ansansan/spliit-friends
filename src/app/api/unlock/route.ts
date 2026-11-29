import { timingSafeEqual } from 'node:crypto'
import {
  GATE_COOKIE,
  GATE_MAX_AGE_SECONDS,
  gateToken,
  safeNext,
} from '@/lib/site-gate'
import { NextResponse, type NextRequest } from 'next/server'

export async function POST(request: NextRequest) {
  const form = await request.formData()
  const next = safeNext(form.get('next'))
  const given = String(form.get('password') ?? '').trim()
  const password = process.env.SITE_PASSWORD

  if (!password) return NextResponse.redirect(new URL(next, request.url), 303)

  const [a, b] = await Promise.all([gateToken(given), gateToken(password)])
  if (!timingSafeEqual(Buffer.from(a), Buffer.from(b))) {
    // Slow down guessing a little.
    await new Promise((r) => setTimeout(r, 800))
    const url = new URL('/unlock', request.url)
    url.searchParams.set('next', next)
    url.searchParams.set('error', '1')
    return NextResponse.redirect(url, 303)
  }

  const response = NextResponse.redirect(new URL(next, request.url), 303)
  response.cookies.set(GATE_COOKIE, b, {
    httpOnly: true,
    secure: request.nextUrl.protocol === 'https:',
    sameSite: 'lax',
    path: '/',
    maxAge: GATE_MAX_AGE_SECONDS,
  })
  return response
}
