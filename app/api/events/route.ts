// Server-Sent Events: живая лента для панели. feed — новое событие, touch — данные изменились.
import { isAuthed } from '@/lib/session'
import { bus } from '@/lib/events'
import { startScheduler } from '@/lib/scheduler'
import type { FeedEvent } from '@/lib/types'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!(await isAuthed())) return new Response('unauthorized', { status: 401 })
  startScheduler()
  const enc = new TextEncoder()
  let cleanup = () => {}
  const stream = new ReadableStream({
    start(ctrl) {
      const send = (event: string, data: unknown) => {
        try {
          ctrl.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
        } catch {
          cleanup()
        }
      }
      const onFeed = (e: FeedEvent) => send('feed', e)
      const onTouch = (w: string) => send('touch', w)
      bus.on('event', onFeed)
      bus.on('touch', onTouch)
      const hb = setInterval(() => send('ping', Date.now()), 15000)
      send('hello', Date.now())
      cleanup = () => {
        clearInterval(hb)
        bus.off('event', onFeed)
        bus.off('touch', onTouch)
      }
      req.signal.addEventListener('abort', () => {
        cleanup()
        try {
          ctrl.close()
        } catch {}
      })
    },
    cancel() {
      cleanup()
    },
  })
  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' },
  })
}
