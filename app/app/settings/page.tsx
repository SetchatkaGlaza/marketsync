import type { Metadata } from 'next'
import { getDb } from '@/lib/db'
import { getAlerts } from '@/lib/alerts'
import { EMPTY_CREDENTIALS, SECRET_FIELDS, envName, getCredentials, getSync, isConfigured, isDemo } from '@/lib/settings'
import type { Service } from '@/lib/types'
import { AlertsForm, DemoReset, ServiceCard, SyncForm, type ServiceView } from '@/components/app/Settings'

export const metadata: Metadata = { title: 'Настройки' }
export const dynamic = 'force-dynamic'

const META: Record<Service, { about: string; docs: string; labels: Record<string, [string, string?]> }> = {
  ozon: {
    about: 'Seller API: заказы FBS, остатки, экземпляры с кодами маркировки',
    docs: 'https://docs.ozon.ru/api/seller/',
    labels: { clientId: ['Client-Id', '123456'], apiKey: ['Api-Key'], warehouseId: ['ID склада FBS', '22000000000000'] },
  },
  wb: {
    about: 'Marketplace API: сборочные задания, остатки по штрихкодам, SGTIN',
    docs: 'https://dev.wildberries.ru/openapi/orders-fbs',
    labels: { token: ['Токен (категория «Маркетплейс»)'], warehouseId: ['ID склада продавца', '1234567'] },
  },
  ym: {
    about: 'Partner API: заказы FBS, остатки, идентификаторы маркировки',
    docs: 'https://yandex.ru/dev/market/partner-api/doc/ru/',
    labels: { apiKey: ['Api-Key'], campaignId: ['ID кампании (магазина)', '21000000'] },
  },
  ms: {
    about: 'JSON API 1.2: заказы покупателей с резервом, отгрузки, отчёт об остатках',
    docs: 'https://dev.moysklad.ru/doc/api/remap/1.2/',
    labels: {
      token: ['Токен доступа'],
      organizationId: ['ID юрлица', 'uuid'],
      storeId: ['ID склада', 'uuid'],
      agentId: ['ID контрагента «Маркетплейсы»', 'uuid'],
      salesChannelId: ['ID канала продаж (необязательно)', 'uuid'],
      cancelStateId: ['ID статуса «Отменён» (необязательно)', 'uuid'],
    },
  },
  chz: {
    about: 'True API ГИС МТ: проверка статуса кодов перед продажей',
    docs: 'https://markirovka.crpt.ru/',
    labels: { token: ['Токен True API'], inn: ['ИНН участника', '3525000000'] },
  },
}

export default function SettingsPage() {
  const db = getDb()
  const c = getCredentials(db) as unknown as Record<Service, Record<string, string>>
  const sync = getSync(db)
  const alerts = getAlerts(db)
  const views: ServiceView[] = (['ozon', 'wb', 'ym', 'ms', 'chz'] as Service[]).map((s) => ({
    service: s,
    live: isConfigured(s),
    enabled: sync.enabled[s],
    about: META[s].about,
    docs: META[s].docs,
    fields: Object.keys(EMPTY_CREDENTIALS[s]).map((k) => {
      const secret = SECRET_FIELDS[s].includes(k)
      const v = c[s][k] ?? ''
      const env = envName(s, k)
      return {
        key: k,
        label: META[s].labels[k]?.[0] ?? k,
        hint: META[s].labels[k]?.[1],
        secret,
        value: secret ? '' : v,
        masked: secret && v ? `••••${v.slice(-4)}` : '',
        env: env && process.env[env] ? env : null,
        full: secret,
      }
    }),
  }))
  return (
    <>
      <div className="ph">
        <div>
          <h2 className="display">Настройки</h2>
          <p>Ключи хранятся в базе в зашифрованном виде (AES-256-GCM) или берутся из переменных окружения. Сервис без ключей работает через демо-симулятор.</p>
        </div>
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', alignItems: 'start' }} data-set-grid>
        <div className="stack" style={{ gap: 16 }}>
          {views.map((v) => (
            <ServiceCard key={v.service} v={v} />
          ))}
        </div>
        <div className="stack" style={{ gap: 16 }}>
          <SyncForm interval={sync.interval} autoMarking={sync.autoMarking} demo={isDemo()} />
          <AlertsForm chat={alerts.telegramChat} hasToken={!!alerts.telegramToken} onError={alerts.onError} onBigOrder={alerts.onBigOrder} onLowStock={alerts.onLowStock} />
          {isDemo() && <DemoReset />}
        </div>
      </div>
    </>
  )
}
