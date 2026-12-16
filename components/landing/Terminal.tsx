'use client'
// «Терминал»: строки реальных вызовов API печатаются по одной, по кругу.
import { useEffect, useRef, useState } from 'react'

const LINES: { svc: string; m: string; p: string; s: string; cls: 'ok' | 'bad' | 'warn' }[] = [
  { svc: 'ozon', m: 'POST', p: '/v3/posting/fbs/unfulfilled/list', s: '200 · 3 новых', cls: 'ok' },
  { svc: 'wb', m: 'GET', p: '/api/v3/orders/new', s: '200 · 2 новых', cls: 'ok' },
  { svc: 'ym', m: 'GET', p: '/v2/campaigns/{id}/orders', s: '420 лимит', cls: 'warn' },
  { svc: 'ym', m: 'GET', p: '/v2/campaigns/{id}/orders', s: '200 · повтор', cls: 'ok' },
  { svc: 'ms', m: 'POST', p: '/api/remap/1.2/entity/customerorder', s: '200 · резерв', cls: 'ok' },
  { svc: 'chz', m: 'POST', p: '/api/v3/true-api/cises/info', s: '200 · в обороте', cls: 'ok' },
  { svc: 'ozon', m: 'POST', p: '/v6/fbs/posting/product/exemplar/set', s: '200', cls: 'ok' },
  { svc: 'wb', m: 'PUT', p: '/api/v3/orders/{id}/meta/sgtin', s: '204', cls: 'ok' },
  { svc: 'ms', m: 'GET', p: '/api/remap/1.2/report/stock/all/current', s: '200 · 30 SKU', cls: 'ok' },
  { svc: 'ozon', m: 'POST', p: '/v2/products/stocks', s: '200 · 4 изменения', cls: 'ok' },
  { svc: 'wb', m: 'PUT', p: '/api/v3/stocks/{warehouseId}', s: '409 · 1 штрихкод', cls: 'bad' },
  { svc: 'ym', m: 'PUT', p: '/v2/campaigns/{id}/offers/stocks', s: '200', cls: 'ok' },
]
const COLORS: Record<string, string> = { ozon: '#7aa6ff', wb: '#ec8cf9', ym: '#fde047', ms: '#4ade80', chz: '#fdba74' }
const MCOL: Record<string, string> = { GET: '#60a5fa', POST: '#a78bfa', PUT: '#22d3ee' }

export function Terminal() {
  const [n, setN] = useState(LINES.length)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let started = false
    let t: ReturnType<typeof setInterval> | undefined
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !started) {
        started = true
        setN(0)
        t = setInterval(() => setN((k) => (k >= LINES.length + 4 ? 0 : k + 1)), 520)
      }
    })
    if (box.current) io.observe(box.current)
    return () => {
      io.disconnect()
      if (t) clearInterval(t)
    }
  }, [])
  const shown = LINES.slice(0, Math.min(n, LINES.length))
  return (
    <div className="term mono" ref={box} aria-label="Пример журнала запросов к API">
      <div className="term__head">
        <i />
        <i />
        <i />
        <span>marketsync · sync tick #48213</span>
      </div>
      <div className="term__body">
        {shown.map((l, i) => (
          <div className="term__line" key={i}>
            <span className="svcn" style={{ color: COLORS[l.svc] }}>
              {l.svc}
            </span>
            <span className="m" style={{ color: MCOL[l.m] }}>
              {l.m}
            </span>
            <span className="p">{l.p}</span>
            <span className={l.cls}>{l.s}</span>
          </div>
        ))}
        <span className="term__caret" />
      </div>
    </div>
  )
}
