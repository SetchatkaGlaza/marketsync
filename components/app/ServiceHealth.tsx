// Здоровье сервисов: статус последнего обмена и полоса за 24 часа.
import Link from 'next/link'
import { ago, ms } from '@/lib/fmt'
import type { ServiceState } from '@/lib/queries'
import { SERVICE_META } from '@/lib/types'
import { Svc } from '../ui/Svc'

export function ServiceHealth({ services }: { services: ServiceState[] }) {
  return (
    <div className="svcs-health">
      {services.map((s) => {
        const dot = !s.enabled ? 'live-dot--off' : s.lastOk === false ? 'live-dot--bad' : s.lastOk === null ? 'live-dot--off' : ''
        return (
          <Link href={`/app/sync?service=${s.service}`} className="svch" key={s.service}>
            <Svc s={s.service} size={32} />
            <span style={{ minWidth: 0 }}>
              <b style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>{SERVICE_META[s.service].name}</b>
              <span className="hb" aria-label="Обмены за 24 часа">
                {s.hours.map((h, i) => (
                  <i key={i} className={h === 1 ? 'ok' : h === 0.5 ? 'mid' : h === 0 ? 'bad' : ''} style={{ ['--i' as string]: i }} />
                ))}
              </span>
            </span>
            <span style={{ display: 'grid', justifyItems: 'end', gap: 6 }} title={s.avgMs ? `Средний обмен ~${ms(s.avgMs)}` : undefined}>
              <span className={`pill pill--plain ${s.live ? 'pill--ok' : 'pill--brand'}`} style={{ height: 20, fontSize: 11 }}>
                {s.live ? 'API' : 'демо'}
              </span>
              <span className="row" style={{ gap: 6 }}>
                <span className={`live-dot ${dot}`} style={{ width: 6, height: 6 }} />
                <small className="num" suppressHydrationWarning style={{ whiteSpace: 'nowrap' }}>
                  {!s.enabled ? 'пауза' : s.lastAt ? ago(s.lastAt) : 'нет данных'}
                </small>
              </span>
            </span>
          </Link>
        )
      })}
    </div>
  )
}
