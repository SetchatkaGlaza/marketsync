'use client'
import { useActionState, useState } from 'react'
import { login } from '@/app/app/actions'
import { Icon } from '../ui/Icon'

export function LoginForm({ next, demo }: { next: string; demo: boolean }) {
  const [state, action, pending] = useActionState(login, {})
  const [user, setUser] = useState(demo ? 'admin' : '')
  const [pass, setPass] = useState(demo ? 'demo12345' : '')
  const [show, setShow] = useState(false)
  return (
    <form action={action} className="stack" style={{ gap: 14 }}>
      <input type="hidden" name="next" value={next} />
      <label className="label">
        Логин
        <input className="input" name="user" autoComplete="username" value={user} onChange={(e) => setUser(e.target.value)} required />
      </label>
      <label className="label">
        Пароль
        <span style={{ position: 'relative' }}>
          <input className="input" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} required style={{ paddingRight: 46 }} />
          <button type="button" className="btn btn--icon btn--ghost btn--sm" onClick={() => setShow((s) => !s)} aria-label={show ? 'Скрыть пароль' : 'Показать пароль'} style={{ position: 'absolute', right: 5, top: 5 }}>
            <Icon name={show ? 'x' : 'key'} size={15} />
          </button>
        </span>
      </label>
      {state?.error && (
        <p className="pill pill--bad" role="alert" style={{ height: 'auto', padding: '8px 12px', borderRadius: 12 }}>
          {state.error}
        </p>
      )}
      <button className="btn btn--primary btn--lg" disabled={pending} style={{ marginTop: 6 }}>
        {pending ? <Icon name="refresh" className="spin" size={17} /> : <Icon name="arrowRight" size={17} />}
        Войти в панель
      </button>
      {demo && (
        <p className="faint" style={{ fontSize: 13, textAlign: 'center' }}>
          Демо-доступ уже подставлен: <span className="mono">admin / demo12345</span>
        </p>
      )}
    </form>
  )
}
