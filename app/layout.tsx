import type { Metadata, Viewport } from 'next'
import { preload } from 'react-dom'
import './fonts.css'
import './globals.css'
import { THEME_SCRIPT } from '@/components/ui/ThemeToggle'

const url = process.env.PUBLIC_URL || 'http://localhost:3000'

export const metadata: Metadata = {
  metadataBase: new URL(url),
  title: { default: 'MarketSync — заказы Ozon, WB и Маркета в МойСклад', template: '%s · MarketSync' },
  description:
    'Заказы Ozon, Wildberries и Яндекс Маркета автоматически попадают в МойСклад с резервом, остатки возвращаются на площадки за секунды, коды «Честного знака» передаются в один скан.',
  openGraph: { type: 'website', locale: 'ru_RU', siteName: 'MarketSync', images: ['/og.png'] },
  icons: { icon: '/icon.svg' },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#06070b' },
    { media: '(prefers-color-scheme: light)', color: '#f4f5fa' },
  ],
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // кириллица и «ядро» латиницы нужны первому экрану — грузим их сразу, не дожидаясь CSS
  for (const f of ['onest-cyrillic', 'onest-core', 'unbounded-cyrillic', 'unbounded-core'])
    preload(`/fonts/${f}.woff2`, { as: 'font', type: 'font/woff2', crossOrigin: '' })
  return (
    <html lang="ru" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <div className="aurora" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className="noise" aria-hidden="true" />
        {children}
      </body>
    </html>
  )
}
