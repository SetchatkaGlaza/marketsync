import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { ordersList } from '@/lib/queries'
import { rub, when } from '@/lib/fmt'
import { MARKING_LABEL, STATUS_LABEL, productImg, type MarkingState } from '@/lib/types'
import { Icon } from '@/components/ui/Icon'
import { Svc } from '@/components/ui/Svc'
import { OrdersFilters } from '@/components/app/OrdersFilters'
import { OrderDrawer } from '@/components/app/OrderDrawer'
import { OrderRow } from '@/components/app/OrderRow'

export const metadata: Metadata = { title: 'Заказы' }
export const dynamic = 'force-dynamic'

const MK_CLASS: Record<string, string> = { waiting: 'pill--warn', partial: 'pill--warn', ready: 'pill--info', sent: 'pill--ok', error: 'pill--bad' }

export default async function OrdersPage({ searchParams }: PageProps<'/app/orders'>) {
  const sp = await searchParams
  const str = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : undefined)
  const page = Number(str('page') ?? 1) || 1
  const data = ordersList({ channel: str('channel'), status: str('status'), q: str('q'), page, problem: str('problem') === '1' })
  const qs = (p: number) => {
    const n = new URLSearchParams()
    for (const k of ['channel', 'status', 'q', 'problem']) if (str(k)) n.set(k, str(k)!)
    n.set('page', String(p))
    return `/app/orders?${n}`
  }
  const now = Date.now()
  return (
    <>
      <div className="ph">
        <div>
          <h2 className="display">Заказы</h2>
          <p>Все заказы FBS с площадок. Новые появляются автоматически — страница обновляется сама.</p>
        </div>
      </div>
      <Suspense>
        <OrdersFilters counts={data.counts} problems={data.problems} />
      </Suspense>
      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="scroll-x">
          <table className="table orders-table">
            <thead>
              <tr>
                <th>Заказ</th>
                <th>Товары</th>
                <th className="hide-md">Город</th>
                <th>Статус</th>
                <th className="hide-sm">МойСклад</th>
                <th className="hide-sm">Маркировка</th>
                <th className="r">Сумма</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((o) => (
                <Suspense key={o.id}>
                  <OrderRow id={o.id} fresh={now - o.created_at < 60000}>
                    <td>
                      <div className="row" style={{ gap: 12 }}>
                        <Svc s={o.channel} size={30} />
                        <div>
                          <b className="mono" style={{ fontSize: 13.5, fontWeight: 600, whiteSpace: 'nowrap' }}>
                            {o.number}
                          </b>
                          <div className="faint" style={{ fontSize: 12.5 }} suppressHydrationWarning>
                            {when(o.created_at)}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td style={{ maxWidth: 280 }}>
                      <div className="row" style={{ gap: 10 }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {o.image && <img className="thumb" src={productImg(o.image)!} alt="" width={36} height={36} loading="lazy" style={{ ['--s' as string]: '36px' }} />}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: 14 }}>{o.first}</div>
                          {o.items > 1 && <small className="faint">ещё {o.items - 1} шт.</small>}
                        </div>
                      </div>
                    </td>
                    <td className="hide-md muted" style={{ whiteSpace: 'nowrap' }}>{o.city}</td>
                    <td>
                      <span className={`pill st-${o.status}`}>{STATUS_LABEL[o.status]}</span>
                    </td>
                    <td className="hide-sm">
                      {o.error ? (
                        <span className="pill pill--bad" title={o.error}>
                          ошибка
                        </span>
                      ) : o.ms_id ? (
                        <span className="row" style={{ gap: 6, color: 'var(--t-ms)', fontSize: 13, whiteSpace: 'nowrap' }}>
                          <Icon name="check" size={15} /> {o.status === 'shipped' || o.status === 'delivered' ? 'отгрузка' : o.status === 'cancelled' ? 'резерв снят' : 'в резерве'}
                        </span>
                      ) : o.status === 'cancelled' ? (
                        <span className="faint">—</span>
                      ) : (
                        <span className="row" style={{ gap: 6, color: 'var(--faint)', fontSize: 13, whiteSpace: 'nowrap' }}>
                          <Icon name="clock" size={14} /> в очереди
                        </span>
                      )}
                    </td>
                    <td className="hide-sm">{o.marking === 'none' ? <span className="faint">—</span> : <span className={`pill ${MK_CLASS[o.marking] ?? ''}`}>{MARKING_LABEL[o.marking as MarkingState] ?? o.marking}</span>}</td>
                    <td className="r">
                      <b className="num" style={{ whiteSpace: 'nowrap' }}>{rub(o.total)}</b>
                    </td>
                  </OrderRow>
                </Suspense>
              ))}
            </tbody>
          </table>
        </div>
        {!data.rows.length && (
          <div className="empty">
            <Icon name="search" size={28} />
            Заказов по этим условиям нет
          </div>
        )}
        <div className="pager">
          <span>
            {data.total ? `${(data.page - 1) * 25 + 1}–${Math.min(data.total, data.page * 25)} из ${data.total}` : '0'}
          </span>
          {data.page > 1 ? (
            <Link className="btn btn--sm btn--icon" href={qs(data.page - 1)} aria-label="Назад" scroll={false}>
              <Icon name="chevron" size={15} style={{ transform: 'rotate(180deg)' }} />
            </Link>
          ) : (
            <button className="btn btn--sm btn--icon" disabled aria-label="Назад">
              <Icon name="chevron" size={15} style={{ transform: 'rotate(180deg)' }} />
            </button>
          )}
          <span className="num">
            {data.page} / {data.pages}
          </span>
          {data.page < data.pages ? (
            <Link className="btn btn--sm btn--icon" href={qs(data.page + 1)} aria-label="Вперёд" scroll={false}>
              <Icon name="chevron" size={15} />
            </Link>
          ) : (
            <button className="btn btn--sm btn--icon" disabled aria-label="Вперёд">
              <Icon name="chevron" size={15} />
            </button>
          )}
        </div>
      </div>
      <Suspense>
        <OrderDrawer />
      </Suspense>
    </>
  )
}
