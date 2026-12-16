'use client'
// Правила выгрузки остатков: буфер и доля для каждой площадки + живой пример расчёта.
import { useState, useTransition } from 'react'
import { saveRules } from '@/app/app/actions'
import { channelQty, type StockRules } from '@/lib/stock'
import { CHANNELS, SERVICE_META } from '@/lib/types'
import { Icon } from '../ui/Icon'
import { Svc } from '../ui/Svc'
import { useLive } from './Live'

export function RulesEditor({ initial }: { initial: StockRules }) {
  const [r, setR] = useState(initial)
  const [sample, setSample] = useState(12)
  const [busy, start] = useTransition()
  const { toast } = useLive()
  const dirty = JSON.stringify(r) !== JSON.stringify(initial)
  return (
    <div className="card card--pad" data-rules>
      <div className="card__head">
        <div>
          <div className="card__title">
            <Icon name="filter" size={16} /> Правила выгрузки
          </div>
          <div className="card__sub">Сколько показывать площадкам из свободного остатка</div>
        </div>
      </div>
      <div className="stack" style={{ gap: 16 }}>
        {CHANNELS.map((c) => (
          <div key={c} style={{ display: 'grid', gap: 8 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="row" style={{ gap: 8 }}>
                <Svc s={c} size={24} />
                <b style={{ fontWeight: 550 }}>{SERVICE_META[c].name}</b>
              </span>
              <span className="num faint" style={{ fontSize: 13 }}>
                {r.share[c]}% · буфер {r.buffer[c]}
              </span>
            </div>
            <div className="row" style={{ gap: 12 }}>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={r.share[c]}
                onChange={(e) => setR({ ...r, share: { ...r.share, [c]: Number(e.target.value) } })}
                className="range"
                style={{ ['--c' as string]: `var(--c-${c})`, ['--v' as string]: `${r.share[c]}%` }}
                aria-label={`Доля для ${SERVICE_META[c].name}`}
              />
              <input className="input num-in" type="number" min={0} max={99} value={r.buffer[c]} onChange={(e) => setR({ ...r, buffer: { ...r.buffer, [c]: Number(e.target.value) } })} aria-label={`Буфер для ${SERVICE_META[c].name}`} />
            </div>
          </div>
        ))}
        <div className="set-row" style={{ paddingTop: 4 }}>
          <div>
            <b>Минимальный остаток</b>
            <small>Если свободно меньше — всем площадкам 0</small>
          </div>
          <input className="input num-in" type="number" min={0} max={99} value={r.minFree} onChange={(e) => setR({ ...r, minFree: Number(e.target.value) })} aria-label="Минимальный остаток" />
        </div>
        <div style={{ padding: 14, borderRadius: 16, background: 'var(--surface)', border: '1px dashed var(--border-2)' }}>
          <div className="row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
            <span className="muted">Пример: свободно в МойСклад</span>
            <span className="row" style={{ gap: 6 }}>
              <button className="btn btn--sm btn--icon btn--ghost" onClick={() => setSample((s) => Math.max(0, s - 1))} aria-label="Меньше">
                −
              </button>
              <b className="num" style={{ minWidth: 26, textAlign: 'center' }}>
                {sample}
              </b>
              <button className="btn btn--sm btn--icon btn--ghost" onClick={() => setSample((s) => s + 1)} aria-label="Больше">
                +
              </button>
            </span>
          </div>
          <div className="grid g-3" style={{ gap: 8, marginTop: 10, gridTemplateColumns: 'repeat(3, 1fr)' }}>
            {CHANNELS.map((c) => (
              <div key={c} className="row" style={{ gap: 8, justifyContent: 'center', padding: 8, borderRadius: 12, background: 'var(--surface-2)' }}>
                <Svc s={c} size={20} title={false} />
                <b className="num">{channelQty(sample, c, r)}</b>
              </div>
            ))}
          </div>
        </div>
        <button
          className="btn btn--primary"
          disabled={!dirty || busy}
          onClick={() =>
            start(async () => {
              const res = await saveRules(r)
              if (res.ok) toast('ok', 'Сохранено', 'Новые остатки уйдут в следующем цикле')
              else toast('bad', 'Ошибка', res.error)
            })
          }
        >
          {busy ? <Icon name="refresh" size={16} className="spin" /> : <Icon name="check" size={16} />}
          Сохранить правила
        </button>
      </div>
    </div>
  )
}
