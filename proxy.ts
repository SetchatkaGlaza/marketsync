// Панель /app и её API — только после входа (подпись cookie проверяется в lib/auth.ts на сервере).
import { NextResponse, type NextRequest } from 'next/server'

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl
  if (!req.cookies.has('ms_session')) {
    if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    const url = req.nextUrl.clone()
    url.pathname = '/login'
    url.search = pathname === '/app' ? '' : `?next=${encodeURIComponent(pathname)}`
    return NextResponse.redirect(url)
  }
  return NextResponse.next()
}

export const config = {
  matcher: ['/app/:path*', '/app', '/api/events', '/api/orders/:path*', '/api/search', '/api/dm'],
}
