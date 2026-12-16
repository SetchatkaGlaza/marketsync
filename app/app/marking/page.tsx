import type { Metadata } from 'next'
import { Suspense } from 'react'
import { markingQueue } from '@/lib/queries'
import { isDemo } from '@/lib/settings'
import { num } from '@/lib/fmt'
import { productImg } from '@/lib/types'
import { MarkingDesk } from '@/components/app/MarkingDesk'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { Icon } from '@/components/ui/Icon'
import { Spotlight } from '@/components/ui/Spotlight'
import { Svc } from '@/components/ui/Svc'

export const metadata: Metadata = { title: 'Маркировка' }
export const dynamic = 'force-dynamic'

export default function MarkingPage() {
  const q = markingQueue()
  const free = q.pool.reduce((s, p) => s + p.free, 0)
  return (
    <>
      <div className="ph">
        <div>
          <h2 className="display">Маркировка «Честный знак»</h2>
          <p>Отсканируйте коды DataMatrix для каждого экземпляра. Код проверяется в ГИС МТ и передаётся площадке до отгрузки.</p>
        </div>
        <span className={`pill ${q.chzLive ? 'pill--ok' : 'pill--brand'}`}>
          <Svc s="chz" size={18} title={false} /> {q.chzLive ? 'ГИС МТ подключена' : 'ГИС МТ: демо-проверка'}
        </span>
      </div>
      <div className="grid g-kpi" style={{ marginBottom: 16 }}>
        {[
          { l: 'Ждут коды', i: 'scan' as const, v: q.list.filter((o) => o.have < o.need).length, s: 'заказов в очереди' },
          { l: 'Передано сегодня', i: 'send' as const, v: q.sentToday, s: 'заказов с кодами' },
          { l: 'Свободных кодов', i: 'barcode' as const, v: free, s: 'в обороте, можно продавать' },
          { l: 'Выведено из оборота', i: 'check' as const, v: q.stats.sold ?? 0, s: `ещё ${num(q.stats.sent ?? 0)} в пути` },
        ].map((k) => (
          <Spotlight key={k.l} className="kpi">
            <div className="kpi__label">
              <span className="kpi__ico">
                <Icon name={k.i} size={15} />
              </span>
              {k.l}
            </div>
            <div className="kpi__val">
              <AnimatedNumber value={k.v} />
            </div>
            <div className="kpi__foot">{k.s}</div>
          </Spotlight>
        ))}
      </div>
      <Suspense>
        <MarkingDesk list={q.list} demo={isDemo()} />
      </Suspense>
      <section className="card card--pad" style={{ marginTop: 16 }}>
        <div className="card__head">
          <div>
            <div className="card__title">Пул кодов по моделям</div>
            <div className="card__sub">Коды, заказанные в «Честном знаке» и нанесённые на товар</div>
          </div>
          <div className="legend">
            <span>
              <i style={{ background: 'var(--ok)' }} />
              свободно
            </span>
            <span>
              <i style={{ background: 'var(--brand-2)' }} />в заказах
            </span>
            <span>
              <i style={{ background: 'var(--brand)' }} />
              продано
            </span>
            <span>
              <i style={{ background: 'var(--bad)' }} />
              выбыли/брак
            </span>
          </div>
        </div>
        <div className="grid g-3" style={{ gap: 10 }}>
          {q.pool.map((p) => {
            const tot = Math.max(1, p.free + p.assigned + p.sent + p.sold + p.bad)
            return (
              <div key={p.model} className="row" style={{ gap: 12, padding: 12, borderRadius: 16, background: 'var(--surface)', border: '1px solid var(--border)' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="thumb" src={productImg(p.image)!} alt="" width={44} height={44} loading="lazy" style={{ ['--s' as string]: '44px' }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <b style={{ fontWeight: 550, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</b>
                    <small className="num" style={{ color: p.free < 5 ? 'var(--warn)' : 'var(--ok)' }}>
                      {p.free} своб.
                    </small>
                  </div>
                  <div style={{ display: 'flex', height: 6, borderRadius: 9, overflow: 'hidden', marginTop: 8, background: 'var(--surface-3)' }}>
                    <i style={{ width: `${(p.free / tot) * 100}%`, background: 'var(--ok)' }} />
                    <i style={{ width: `${((p.assigned + p.sent) / tot) * 100}%`, background: 'var(--brand-2)' }} />
                    <i style={{ width: `${(p.sold / tot) * 100}%`, background: 'var(--brand)' }} />
                    <i style={{ width: `${(p.bad / tot) * 100}%`, background: 'var(--bad)' }} />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </>
  )
}
