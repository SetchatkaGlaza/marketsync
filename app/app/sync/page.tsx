import type { Metadata } from 'next'
import Link from 'next/link'
import { syncRuns } from '@/lib/queries'
import { ms, num } from '@/lib/fmt'
import { SERVICE_META, type Service } from '@/lib/types'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { Icon } from '@/components/ui/Icon'
import { Spotlight } from '@/components/ui/Spotlight'
import { Svc } from '@/components/ui/Svc'
import { RunList } from '@/components/app/RunList'
import { ServiceHealth } from '@/components/app/ServiceHealth'

export const metadata: Metadata = { title: 'Журнал API' }
export const dynamic = 'force-dynamic'

export default async function SyncPage({ searchParams }: PageProps<'/app/sync'>) {
  const sp = await searchParams
  const service = typeof sp.service === 'string' ? sp.service : undefined
  const errors = sp.errors === '1'
  const page = Number(sp.page ?? 1) || 1
  const d = syncRuns({ service, errors, page })
  const href = (p: Record<string, string | undefined>) => {
    const n = new URLSearchParams()
    const m = { service, errors: errors ? '1' : undefined, ...p }
    for (const [k, v] of Object.entries(m)) if (v) n.set(k, v)
    return `/app/sync${n.size ? `?${n}` : ''}`
  }
  return (
    <>
      <div className="ph">
        <div>
          <h2 className="display">Журнал API</h2>
          <p>Каждый цикл синхронизации и каждый HTTP-запрос к площадкам, МойСклад и ГИС МТ. Токены в журнале не сохраняются.</p>
        </div>
      </div>
      <div className="grid g-kpi" style={{ marginBottom: 16 }}>
        <Spotlight className="kpi">
          <div className="kpi__label">
            <span className="kpi__ico">
              <Icon name="refresh" size={15} />
            </span>
            Прогонов за сутки
          </div>
          <div className="kpi__val">
            <AnimatedNumber value={d.stats.runs} />
          </div>
          <div className="kpi__foot">успешно {Math.round(d.stats.okRate * 1000) / 10}%</div>
        </Spotlight>
        <Spotlight className="kpi">
          <div className="kpi__label">
            <span className="kpi__ico">
              <Icon name="link" size={15} />
            </span>
            HTTP-запросов
          </div>
          <div className="kpi__val">
            <AnimatedNumber value={d.stats.calls} />
          </div>
          <div className="kpi__foot">за последние 24 часа</div>
        </Spotlight>
        <Spotlight className="kpi">
          <div className="kpi__label">
            <span className="kpi__ico">
              <Icon name="clock" size={15} />
            </span>
            Среднее время ответа
          </div>
          <div className="kpi__val">{ms(d.stats.avgCall)}</div>
          <div className="kpi__foot">по всем сервисам</div>
        </Spotlight>
        <Spotlight className="kpi">
          <div className="kpi__label">
            <span className="kpi__ico">
              <Icon name="zap" size={15} />
            </span>
            Упёрлись в лимит
          </div>
          <div className="kpi__val">
            <AnimatedNumber value={d.stats.retries} />
          </div>
          <div className="kpi__foot">429/420 — повторены автоматически</div>
        </Spotlight>
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) 340px', alignItems: 'start' }} data-stock-grid>
        <div className="card" style={{ overflow: 'hidden' }}>
          <div className="filters" style={{ padding: '14px 16px', margin: 0, borderBottom: '1px solid var(--border)' }}>
            <Link href={href({ service: undefined })} className={`chip${!service ? ' is-on' : ''}`}>
              Все сервисы
            </Link>
            {(['ozon', 'wb', 'ym', 'ms', 'chz'] as Service[]).map((s) => (
              <Link key={s} href={href({ service: s, page: undefined })} className={`chip${service === s ? ' is-on' : ''}`}>
                <Svc s={s} size={18} title={false} /> {SERVICE_META[s].name}
              </Link>
            ))}
            <span style={{ flex: 1 }} />
            <Link href={href({ errors: errors ? undefined : '1', page: undefined })} className={`chip${errors ? ' is-on' : ''}`} style={{ color: errors ? 'var(--bad)' : undefined }}>
              <Icon name="alert" size={14} /> Только ошибки
            </Link>
          </div>
          <RunList key={`${service}-${errors}-${page}`} rows={d.rows} />
          <div className="pager">
            <span>
              {num(d.total)} {d.total % 10 === 1 && d.total % 100 !== 11 ? 'прогон' : 'прогонов'}
            </span>
            {d.page > 1 && (
              <Link className="btn btn--sm" href={href({ page: String(d.page - 1) })}>
                Новее
              </Link>
            )}
            <span className="num">
              {d.page} / {d.pages}
            </span>
            {d.page < d.pages && (
              <Link className="btn btn--sm" href={href({ page: String(d.page + 1) })}>
                Старше
              </Link>
            )}
          </div>
        </div>
        <section className="card card--pad">
          <div className="card__head">
            <div className="card__title">Сервисы за 24 часа</div>
          </div>
          <ServiceHealth services={d.services} />
        </section>
      </div>
    </>
  )
}
