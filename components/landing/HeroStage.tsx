'use client'
// Окно с живой схемой потоков на первом экране.
import { FlowDiagram } from '../flow/FlowDiagram'

export function HeroStage() {
  return (
    <div className="stage card">
      <div className="stage__glow" />
      <div className="stage__bar">
        <span className="dots">
          <i />
          <i />
          <i />
        </span>
        <span className="live-dot" /> Синхронизация работает · демо-магазин NORDA
      </div>
      <FlowDiagram mode="demo" />
    </div>
  )
}
