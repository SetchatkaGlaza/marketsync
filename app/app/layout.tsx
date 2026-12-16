import type { Metadata } from 'next'
import { getDb } from '@/lib/db'
import { requireAuth } from '@/lib/session'
import { getCredentials, isConfigured, isDemo } from '@/lib/settings'
import { Shell } from '@/components/app/Shell'
import type { Service } from '@/lib/types'
import './panel.css'

export const metadata: Metadata = { title: { default: 'Панель', template: '%s · MarketSync' }, robots: { index: false } }
export const dynamic = 'force-dynamic'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireAuth()
  const db = getDb()
  const marking = (db.prepare(`SELECT COUNT(*) AS n FROM orders WHERE marking IN ('waiting','partial','error') AND status IN ('new','reserved','assembly')`).get() as { n: number }).n
  const problems = (db.prepare(`SELECT COUNT(*) AS n FROM orders WHERE (error IS NOT NULL OR marking = 'error') AND status NOT IN ('cancelled','delivered')`).get() as { n: number }).n
  const c = getCredentials(db)
  const liveCount = (['ozon', 'wb', 'ym', 'ms', 'chz'] as Service[]).filter((s) => isConfigured(s, c)).length
  return (
    <Shell badges={{ marking, problems }} demo={isDemo()} liveCount={liveCount}>
      {children}
    </Shell>
  )
}
