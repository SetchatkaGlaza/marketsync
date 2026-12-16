import type { Metadata } from 'next'
import { stockMatrix } from '@/lib/queries'
import { num, rub } from '@/lib/fmt'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { Icon, type IconName } from '@/components/ui/Icon'
import { Spotlight } from '@/components/ui/Spotlight'
import { StockTable } from '@/components/app/StockTable'
import { RulesEditor } from '@/components/app/RulesEditor'

export const metadata: Metadata = { title: 'Остатки' }
export const dynamic = 'force-dynamic'

export default function StockPage() {
  const { list, totals, rules } = stockMatrix()
  const kpi: { l: string; i: IconName; v: number; f?: 'rub'; s: string }[] = [
    { l: 'Единиц на складе', i: 'warehouse', v: totals.units, s: `${totals.skus} SKU · ${num(totals.reserve)} в резерве` },
    { l: 'Себестоимость остатка', i: 'zap', v: totals.value, f: 'rub', s: 'по закупочным ценам' },
    { l: 'Нет в наличии', i: 'alert', v: totals.out, s: 'площадкам отправлен 0' },
    { l: 'Ждут отправки', i: 'clock', v: totals.pending, s: 'изменений уйдёт в следующем цикле' },
  ]
  return (
    <>
      <div className="ph">
        <div>
          <h2 className="display">Остатки</h2>
          <p>Источник правды — МойСклад. На площадки уходит свободный остаток по правилам, только изменения и в пределах лимитов API.</p>
        </div>
      </div>
      <div className="grid g-kpi" style={{ marginBottom: 16 }}>
        {kpi.map((k) => (
          <Spotlight key={k.l} className="kpi">
            <div className="kpi__label">
              <span className="kpi__ico">
                <Icon name={k.i} size={15} />
              </span>
              {k.l}
            </div>
            <div className="kpi__val">
              <AnimatedNumber value={k.v} format={k.f ?? 'int'} />
            </div>
            <div className="kpi__foot">{k.s}</div>
          </Spotlight>
        ))}
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) 340px', alignItems: 'start' }} data-stock-grid>
        <StockTable list={list} />
        <RulesEditor initial={rules} />
      </div>
      <p className="faint" style={{ fontSize: 12.5, marginTop: 12 }}>
        Стоимость в розничных ценах: {rub(list.reduce((s, r) => s + r.quantity * r.price, 0))}
      </p>
    </>
  )
}
