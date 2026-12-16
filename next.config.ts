import type { NextConfig } from 'next'

// Корень проекта задаём явно: иначе Next.js может принять за корень папку выше,
// если там случайно лежит свой package-lock.json (например, C:\Users\<имя>).
const root = process.cwd()

const nextConfig: NextConfig = {
  // Docker и Amvera собирают автономный сервер (NEXT_OUTPUT=standalone в Dockerfile).
  // Локально обычная сборка, чтобы работал `npm start`.
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  outputFileTracingRoot: root,
  turbopack: { root },
  poweredByHeader: false,
  // не генерировать AGENTS.md / CLAUDE.md в корне проекта
  agentRules: false,
  // CSS встраивается в HTML: первый экран рисуется без ожидания отдельных файлов стилей
  experimental: { agentUpgrade: false },
  serverExternalPackages: ['better-sqlite3', 'bwip-js'],
  async headers() {
    return [
      { source: '/(img|fonts)/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ]
  },
}

export default nextConfig
