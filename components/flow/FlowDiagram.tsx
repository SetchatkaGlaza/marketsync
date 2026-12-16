'use client'
// Живая схема: пакеты-заказы летят с площадок в ядро и дальше в МойСклад, остатки возвращаются обратно.
// В режиме demo пакеты генерируются сами (лендинг), в режиме live — по событиям SSE из панели.
import { useEffect, useRef } from 'react'
import { SERVICE_META, type Channel, type FeedEvent, type Service } from '@/lib/types'
import { LogoMark } from '../ui/Logo'
import { Svc } from '../ui/Svc'
import './flow.css'

type NodeId = Service | 'core'
const POS: Record<NodeId, [number, number]> = {
  ozon: [110, 70],
  wb: [110, 220],
  ym: [110, 370],
  core: [500, 220],
  ms: [890, 130],
  chz: [890, 310],
}
const W = 1000
const H = 440

function curve(a: NodeId, b: NodeId): string {
  const [x1, y1] = POS[a]
  const [x2, y2] = POS[b]
  const dx = (x2 - x1) * 0.5
  return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`
}

const LINKS: { id: string; from: NodeId; to: NodeId; color: string }[] = [
  { id: 'ozon-core', from: 'ozon', to: 'core', color: 'var(--c-ozon)' },
  { id: 'wb-core', from: 'wb', to: 'core', color: 'var(--c-wb)' },
  { id: 'ym-core', from: 'ym', to: 'core', color: 'var(--c-ym)' },
  { id: 'core-ms', from: 'core', to: 'ms', color: 'var(--c-ms)' },
  { id: 'core-chz', from: 'core', to: 'chz', color: 'var(--c-chz)' },
]

interface Seg {
  link: string
  reverse: boolean
}
interface Packet {
  segs: Seg[]
  color: string
  start: number
  dur: number
  r: number
  el: SVGGElement
  hits: NodeId[]
  hitIdx: number
}

export interface FlowHandle {
  order: (ch: Channel) => void
  stock: () => void
  marking: (ch: Channel) => void
}

export function FlowDiagram({
  mode = 'demo',
  stats,
  subscribe,
}: {
  mode?: 'demo' | 'live'
  stats?: Partial<Record<Service, string>>
  /** live: подписка на события ленты; возвращает отписку */
  subscribe?: (fn: (e: FeedEvent) => void) => () => void
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const layer = useRef<SVGGElement>(null)
  const paths = useRef<Record<string, SVGPathElement | null>>({})
  const nodes = useRef<Partial<Record<NodeId, HTMLDivElement | null>>>({})
  const packets = useRef<Packet[]>([])

  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let visible = true
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting))
    if (wrap.current) io.observe(wrap.current)

    const hit = (id: NodeId, color: string) => {
      if (id === 'core') {
        const r = document.createElement('i')
        r.className = 'flow__ripple'
        r.style.setProperty('--rc', color)
        wrap.current?.appendChild(r)
        setTimeout(() => r.remove(), 1200)
        return
      }
      const n = nodes.current[id]
      if (!n) return
      n.style.setProperty('--hit', color)
      n.classList.add('is-hit')
      setTimeout(() => n.classList.remove('is-hit'), 420)
    }

    const spawn = (route: [NodeId, NodeId][], color: string, dur = 1500, r = 5) => {
      if (!layer.current || !visible || packets.current.length > 40) return
      const segs: Seg[] = route.map(([a, b]) => {
        const l = LINKS.find((x) => (x.from === a && x.to === b) || (x.from === b && x.to === a))!
        return { link: l.id, reverse: l.from !== a }
      })
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
      g.innerHTML = `<circle r="${r * 2.6}" style="fill:${color}" opacity=".18"/><circle r="${r}" style="fill:${color}"/><circle r="${r * 0.45}" fill="#fff" opacity=".9"/>`
      layer.current.appendChild(g)
      packets.current.push({ segs, color, start: performance.now(), dur: dur * route.length, r, el: g, hits: route.map(([, b]) => b), hitIdx: 0 })
    }

    const api: FlowHandle = {
      order: (ch) => spawn([[ch, 'core'], ['core', 'ms']], `var(--c-${ch})`, 1100, 5.5),
      stock: () => {
        spawn([['ms', 'core']], 'var(--c-ms)', 900, 4)
        setTimeout(() => (['ozon', 'wb', 'ym'] as Channel[]).forEach((c, i) => setTimeout(() => spawn([['core', c]], 'var(--c-ms)', 1000, 3.5), i * 90)), 900)
      },
      marking: (ch) => spawn([['chz', 'core'], ['core', ch]], 'var(--c-chz)', 1000, 4.5),
    }

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const list = packets.current
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i]
        const t = Math.max(0, Math.min(1, (now - p.start) / p.dur))
        const segF = t * p.segs.length
        const si = Math.max(0, Math.min(p.segs.length - 1, Math.floor(segF)))
        while (p.hitIdx < si) hit(p.hits[p.hitIdx++], p.color)
        const local = segF - si
        const seg = p.segs[si]
        const path = paths.current[seg.link]
        if (path) {
          const len = path.getTotalLength()
          const e = local < 0.5 ? 2 * local * local : 1 - Math.pow(-2 * local + 2, 2) / 2
          const pt = path.getPointAtLength((seg.reverse ? 1 - e : e) * len)
          p.el.setAttribute('transform', `translate(${pt.x},${pt.y})`)
        }
        if (t >= 1) {
          hit(p.hits[p.hits.length - 1], p.color)
          p.el.remove()
          list.splice(i, 1)
        }
      }
    }
    if (!reduced) raf = requestAnimationFrame(loop)

    const timers: ReturnType<typeof setTimeout>[] = []
    let unsub: (() => void) | undefined
    if (mode === 'demo' && !reduced) {
      const chans: Channel[] = ['ozon', 'wb', 'ym']
      const next = () => {
        const roll = Math.random()
        const ch = chans[Math.floor(Math.random() * 3)]
        if (roll < 0.62) api.order(ch)
        else if (roll < 0.82) api.stock()
        else api.marking(ch)
        timers.push(setTimeout(next, 650 + Math.random() * 900))
      }
      timers.push(setTimeout(next, 500))
    }
    if (mode === 'live' && subscribe) {
      unsub = subscribe((e) => {
        if (e.type === 'order' && (e.service === 'ozon' || e.service === 'wb' || e.service === 'ym')) api.order(e.service)
        else if (e.type === 'stock' || e.type === 'income') api.stock()
        else if (e.type === 'marking') {
          const ch = (['ozon', 'wb', 'ym'] as Channel[]).find((c) => e.body.includes(SERVICE_META[c].name)) ?? 'ozon'
          api.marking(ch)
        }
      })
      // фоновое «дыхание»: редкие тусклые пакеты, чтобы схема не замирала между событиями
      const amb = () => {
        const ch = (['ozon', 'wb', 'ym'] as Channel[])[Math.floor(Math.random() * 3)]
        spawn([[ch, 'core']], `color-mix(in srgb, var(--c-${ch}) 55%, transparent)`, 1700, 2.5)
        timers.push(setTimeout(amb, 1800 + Math.random() * 2200))
      }
      timers.push(setTimeout(amb, 1200))
    }
    return () => {
      cancelAnimationFrame(raf)
      timers.forEach(clearTimeout)
      unsub?.()
      io.disconnect()
      packets.current.forEach((p) => p.el.remove())
      packets.current = []
    }
  }, [mode, subscribe])

  const pct = (id: NodeId) => ({ left: `${(POS[id][0] / W) * 100}%`, top: `${(POS[id][1] / H) * 100}%` })
  const node = (s: Service, sub: string) => (
    <div key={s} className="flow__node" style={pct(s)} ref={(el) => void (nodes.current[s] = el)}>
      <Svc s={s} size={34} />
      <span className="flow__txt">
        <b>{SERVICE_META[s].name}</b>
        <small>{stats?.[s] ?? sub}</small>
      </span>
    </div>
  )

  return (
    <div className="flow" ref={wrap} role="img" aria-label="Схема: заказы Ozon, Wildberries и Яндекс Маркета идут через MarketSync в МойСклад, остатки возвращаются на площадки, коды маркировки проверяются в Честном знаке">
      <svg className="flow__svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        {LINKS.map((l) => (
          <g key={l.id}>
            <path className="flow__base" d={curve(l.from, l.to)} ref={(el) => void (paths.current[l.id] = el)} />
            <path className="flow__dash" d={curve(l.from, l.to)} style={{ stroke: l.color }} />
            {l.from !== 'core' && <path className="flow__dash flow__dash--back" d={curve(l.from, l.to)} style={{ stroke: 'var(--c-ms)' }} />}
          </g>
        ))}
        <g ref={layer} />
      </svg>
      <div className="flow__glow" />
      <div className="flow__core">
        <div className="flow__core-in">
          <LogoMark size={36} />
          <span>MarketSync</span>
        </div>
      </div>
      <span className="flow__tag" style={{ left: '30%', top: '9%' }}>заказы</span>
      <span className="flow__tag" style={{ left: '30%', top: '91%' }}>остатки</span>
      <span className="flow__tag" style={{ left: '71%', top: '50%' }}>резерв · коды</span>
      {node('ozon', 'заказы FBS')}
      {node('wb', 'сборочные задания')}
      {node('ym', 'заказы FBS')}
      {node('ms', 'заказы · остатки')}
      {node('chz', 'коды маркировки')}
    </div>
  )
}
