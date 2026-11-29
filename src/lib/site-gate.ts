// Friends' instance: one shared password in front of the whole site.
// Enabled only when SITE_PASSWORD is set. The cookie holds a hash of the
// password, so changing SITE_PASSWORD signs every device out.

export const GATE_COOKIE = 'spliit_gate'
export const GATE_MAX_AGE_SECONDS = 400 * 24 * 60 * 60 // browsers cap at 400 days

export async function gateToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`spliit-friends-gate:${password}`)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/** Paths that stay reachable without the password. */
export function isPublicPath(pathname: string): boolean {
  return (
    pathname === '/unlock' ||
    pathname === '/api/unlock' ||
    pathname.startsWith('/api/health') ||
    pathname.startsWith('/api/cron/') ||
    pathname === '/sw.js' ||
    pathname === '/offline.html' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/robots.txt'
  )
}

/** Only same-site relative paths, so the form cannot redirect elsewhere. */
export function safeNext(next: unknown): string {
  if (typeof next !== 'string') return '/'
  if (!next.startsWith('/') || next.startsWith('//') || next.includes('\\'))
    return '/'
  return next
}
