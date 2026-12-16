import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { adminPassword } from '@/lib/auth'
import { isAuthed } from '@/lib/session'
import { LoginForm } from '@/components/app/LoginForm'
import { Logo } from '@/components/ui/Logo'
import { Svc } from '@/components/ui/Svc'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import './login.css'

export const metadata: Metadata = { title: 'Вход', robots: { index: false } }
export const dynamic = 'force-dynamic'

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  if (await isAuthed()) redirect('/app')
  const sp = await searchParams
  const demo = !process.env.ADMIN_PASSWORD && process.env.DEMO_MODE !== '0'
  const closed = adminPassword() === null
  return (
    <main className="login">
      <div className="login__top">
        <Link href="/">
          <Logo size={28} />
        </Link>
        <ThemeToggle />
      </div>
      <div className="login__card card">
        <div className="login__orbit" aria-hidden="true">
          {(['ozon', 'wb', 'ym', 'ms', 'chz'] as const).map((s, i) => (
            <span key={s} style={{ ['--a' as string]: `${i * 72}deg` }}>
              <Svc s={s} size={34} title={false} />
            </span>
          ))}
        </div>
        <h1 className="display">Вход в панель</h1>
        <p className="muted" style={{ marginBottom: 22 }}>
          Заказы, остатки и маркировка — в одном окне.
        </p>
        {closed ? (
          <p className="pill pill--warn" style={{ height: 'auto', padding: '10px 14px', borderRadius: 12 }}>
            Вход закрыт: задайте переменную окружения ADMIN_PASSWORD и перезапустите приложение.
          </p>
        ) : (
          <LoginForm next={typeof sp.next === 'string' ? sp.next : ''} demo={demo} />
        )}
      </div>
    </main>
  )
}
