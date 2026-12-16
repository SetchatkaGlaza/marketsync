// DataMatrix в SVG для печати и экрана маркировки. ?c=код (GS как \x1d).
import { dmSvg } from '@/lib/dm'
import { isAuthed } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!(await isAuthed())) return new Response('unauthorized', { status: 401 })
  const code = new URL(req.url).searchParams.get('c') ?? ''
  if (!code || code.length > 200) return new Response('bad request', { status: 400 })
  try {
    return new Response(dmSvg(code), { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'private, max-age=86400' } })
  } catch (e) {
    return new Response(String((e as Error).message), { status: 400 })
  }
}
