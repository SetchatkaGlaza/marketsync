// Знак MarketSync: две стрелки, замкнутые в кольцо синхронизации.
export function LogoMark({ size = 32, animated = false }: { size?: number; animated?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" style={{ flex: 'none' }}>
      <defs>
        <linearGradient id="lm-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset=".55" stopColor="#3b82f6" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill="url(#lm-g)" />
      <rect x=".5" y=".5" width="39" height="39" rx="11.5" fill="none" stroke="rgba(255,255,255,.35)" />
      <g fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={animated ? { transformOrigin: '20px 20px', animation: 'spin 6s linear infinite' } : undefined}>
        <path d="M28.5 15.5A9.5 9.5 0 0 0 12 13.2" />
        <path d="M11.5 24.5A9.5 9.5 0 0 0 28 26.8" />
        <path d="M12.4 8.6 12 13.2l4.4.9M27.6 31.4l.4-4.6-4.4-.9" />
      </g>
      <circle cx="20" cy="20" r="2.6" fill="#fff" />
    </svg>
  )
}

export function Logo({ size = 30 }: { size?: number }) {
  return (
    <span className="row" style={{ gap: 10 }}>
      <LogoMark size={size} />
      <span className="display" style={{ fontSize: size * 0.56, letterSpacing: '-0.04em' }}>
        Market<span className="grad-text">Sync</span>
      </span>
    </span>
  )
}
