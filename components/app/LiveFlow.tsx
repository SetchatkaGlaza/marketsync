'use client'
import type { Service } from '@/lib/types'
import { FlowDiagram } from '../flow/FlowDiagram'
import { useLive } from './Live'

export function LiveFlow({ stats }: { stats: Partial<Record<Service, string>> }) {
  const { subscribe } = useLive()
  return <FlowDiagram mode="live" subscribe={subscribe} stats={stats} />
}
