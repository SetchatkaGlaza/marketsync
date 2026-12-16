// Next.js вызывает register() один раз при старте сервера — запускаем фоновую синхронизацию.
export async function register() {
  // часовой пояс магазина: границы суток, «сегодня», часы на графиках — по Москве, как у площадок
  process.env.TZ ||= 'Europe/Moscow'
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startScheduler } = await import('./lib/scheduler')
    startScheduler()
  }
}
