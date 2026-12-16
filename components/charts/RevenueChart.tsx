'use client'
// Выручка за 30 дней: накопленные области по площадкам, линия рисуется при появлении, подсказка по наведению.
import { motion } from 'motion/react'
import { useMemo, useRef, useState } from 'react'
import { dayLabel, num, rub } from '@/lib/fmt'
import { CHANNELS, SERVICE_META, type Channel } from '@/lib/types'

type Day = { ts: number; ozon: number; wb: number; ym: number; orders: number }
const W = 760
const H = 250
const PAD = { l: 44, r: 8, t: 12, b: 26 }

function smooth(pts: [number, number][]): string {
  if (!pts.length) return ''
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i]
    const cx = (x0 + x1) / 2
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`
  }
  return d
}

export function RevenueChart({ days }: { days: Day[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const { layers, x, y, max, ticks } = useMemo(() => {
    const totals = days.map((d) => d.ozon + d.wb + d.ym)
    const rawMax = Math.max(1, ...totals)
    const step = Math.pow(10, Math.floor(Math.log10(rawMax)))
    const max = Math.ceil(rawMax / step / 2) * step * 2 || step
    const x = (i: number) => PAD.l + (i / Math.max(1, days.length - 1)) * (W - PAD.l - PAD.r)
    const y = (v: number) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b)
    const acc = days.map(() => 0)
    // снизу вверх: Маркет, WB, Ozon
    const order: Channel[] = ['ym', 'wb', 'ozon']
    const layers = order.map((ch) => {
      const lo = acc.slice()
      days.forEach((d, i) => (acc[i] += d[ch]))
      const top = acc.map((v, i) => [x(i), y(v)] as [number, number])
      const bottom = lo.map((v, i) => [x(i), y(v)] as [number, number]).reverse()
      const line = smooth(top)
      const area = `${line} L${bottom[0][0]},${bottom[0][1]} ${smooth(bottom).slice(1)} Z`
      return { ch, line, area }
    })
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((k) => max * k)
    return { layers, x, y, max, ticks }
  }, [days])

  const onMove = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (days.length - 1))
    setHover(Math.max(0, Math.min(days.length - 1, i)))
  }
  const d = hover !== null ? days[hover] : null

  return (
    <div className="chart" ref={box} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Выручка по дням за 30 дней">
        <defs>
          {CHANNELS.map((ch) => (
            <linearGradient key={ch} id={`rg-${ch}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: `var(--c-${ch})`, stopOpacity: 0.55 }} />
              <stop offset="1" style={{ stopColor: `var(--c-${ch})`, stopOpacity: 0.04 }} />
            </linearGradient>
          ))}
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeDasharray={t ? '3 5' : undefined} />
            <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--faint)">
              {t ? (t >= 1e6 ? `${(t / 1e6).toFixed(1).replace('.', ',')}м` : `${Math.round(t / 1e3)}к`) : '0'}
            </text>
          </g>
        ))}
        {days.map((dd, i) =>
          i % 5 === 4 || i === days.length - 1 ? (
            <text key={dd.ts} x={x(i)} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--faint)">
              {i === days.length - 1 ? 'сегодня' : dayLabel(dd.ts)}
            </text>
          ) : null,
        )}
        {layers.map((l, k) => (
          <g key={l.ch}>
            <motion.path d={l.area} fill={`url(#rg-${l.ch})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 + k * 0.15, duration: 0.8 }} />
            <motion.path
              d={l.line}
              fill="none"
              style={{ stroke: `var(--c-${l.ch})` }}
              strokeWidth={2}
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ delay: k * 0.15, duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
            />
          </g>
        ))}
        {d && hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} stroke="var(--border-2)" />
            {(['ym', 'wb', 'ozon'] as Channel[]).map((ch, k, arr) => {
              const v = arr.slice(0, k + 1).reduce((s, c) => s + d[c], 0)
              return <circle key={ch} cx={x(hover)} cy={y(v)} r={4.5} style={{ fill: `var(--c-${ch})` }} stroke="var(--solid)" strokeWidth={2} />
            })}
          </g>
        )}
      </svg>
      {d && hover !== null && (
        <div className="chart__tip" style={{ left: `${Math.min(84, Math.max(16, (x(hover) / W) * 100))}%` }}>
          <b>{hover === days.length - 1 ? 'Сегодня' : dayLabel(d.ts)}</b>
          {CHANNELS.map((ch) => (
            <div key={ch}>
              <span className="row" style={{ gap: 6 }}>
                <i style={{ width: 8, height: 8, borderRadius: 2, background: `var(--c-${ch})` }} />
                {SERVICE_META[ch].name}
              </span>
              <span className="num">{rub(d[ch])}</span>
            </div>
          ))}
          <div style={{ marginTop: 4, paddingTop: 4, borderTop: '1px solid var(--border)' }}>
            <span>Всего · {num(d.orders)} зак.</span>
            <b className="num" style={{ margin: 0 }}>
              {rub(d.ozon + d.wb + d.ym)}
            </b>
          </div>
        </div>
      )}
      <span className="sr-only">Максимум на шкале {rub(max)}</span>
    </div>
  )
}
