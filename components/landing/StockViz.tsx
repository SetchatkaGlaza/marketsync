'use client'
// Остатки: МойСклад → площадки. Пришёл заказ — свободный остаток уменьшается, и все площадки обновляются.
import { useEffect, useState } from 'react'
import type { Channel } from '@/lib/types'
import { AnimatedNumber } from '../ui/AnimatedNumber'
import { Svc } from '../ui/Svc'

const SHARE: Record<Channel, number> = { ozon: 1, wb: 1, ym: 0.6 }

export function StockViz() {
  const [free, setFree] = useState(24)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setFree((f) => (f <= 6 ? 24 : f - (1 + Math.floor(Math.random() * 3)))), 2300)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="stock-viz" aria-hidden="true">
      <div className="stock-viz__ms">
        <span className="row" style={{ gap: 8 }}>
          <Svc s="ms" size={22} /> Свободно в МойСклад
        </span>
        <b className="num" style={{ fontSize: 16 }}>
          <AnimatedNumber value={free} duration={0.6} from={24} /> шт.
        </b>
      </div>
      {(['ozon', 'wb', 'ym'] as Channel[]).map((ch) => {
        const q = Math.max(0, Math.floor((free - 1) * SHARE[ch]))
        return (
          <div className="stock-viz__row" key={ch}>
            <Svc s={ch} size={24} />
            <div className="bar">
              <i style={{ width: `${(q / 24) * 100}%`, background: `var(--c-${ch})` }} />
            </div>
            <b className="num r">{q}</b>
          </div>
        )
      })}
      <small className="faint" style={{ fontSize: 12 }}>
        Буфер 1 шт. · Маркету — 60% остатка
      </small>
    </div>
  )
}
