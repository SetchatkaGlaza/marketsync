import { isAuthed } from '@/lib/session'
import { orderDetail } from '@/lib/queries'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAuthed())) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const d = orderDetail(Number((await params).id))
  return d ? Response.json(d) : Response.json({ error: 'not found' }, { status: 404 })
}
