import { isAuthed } from '@/lib/session'
import { searchOrders } from '@/lib/queries'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!(await isAuthed())) return Response.json([], { status: 401 })
  return Response.json(searchOrders(new URL(req.url).searchParams.get('q') ?? ''))
}
