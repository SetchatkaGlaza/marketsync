import { SERVICE_META, type Service } from '@/lib/types'

/** Цветной значок службы: OZ, WB, ЯМ, МС, ЧЗ */
export function Svc({ s, size = 26, title }: { s: Service; size?: number; title?: boolean }) {
  return (
    <span className={`svc svc--${s}`} style={{ ['--s' as string]: `${size}px` }} title={title === false ? undefined : SERVICE_META[s].name} aria-label={SERVICE_META[s].name}>
      {SERVICE_META[s].short}
    </span>
  )
}
