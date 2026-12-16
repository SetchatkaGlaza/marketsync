// Проверка сессии в серверных компонентах и обработчиках.
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { COOKIE, verifySession } from './auth'

export async function isAuthed(): Promise<boolean> {
  const c = await cookies()
  return verifySession(c.get(COOKIE)?.value)
}

export async function requireAuth() {
  if (!(await isAuthed())) redirect('/login')
}
