import Link from 'next/link'
import { demoCode } from '@/lib/datamatrix'
import { dmSvg } from '@/lib/dm'
import { makeGtin } from '@/lib/catalog'
import { Header } from '@/components/landing/Header'
import { HeroStage } from '@/components/landing/HeroStage'
import { MiniFeed } from '@/components/landing/MiniFeed'
import { StockViz } from '@/components/landing/StockViz'
import { Steps } from '@/components/landing/Steps'
import { Terminal } from '@/components/landing/Terminal'
import { Waterfall } from '@/components/landing/Waterfall'
import { Icon } from '@/components/ui/Icon'
import { Reveal } from '@/components/ui/Reveal'
import { Spotlight } from '@/components/ui/Spotlight'
import { Svc } from '@/components/ui/Svc'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import type { Service } from '@/lib/types'
import './landing.css'

const MARQUEE: [Service | null, string, string][] = [
  ['ozon', 'Ozon', 'Seller API · FBS'],
  ['wb', 'Wildberries', 'Marketplace API'],
  ['ym', 'Яндекс Маркет', 'Partner API'],
  ['ms', 'МойСклад', 'JSON API 1.2'],
  ['chz', 'Честный знак', 'True API'],
  [null, 'Telegram', 'уведомления'],
  [null, 'Docker', 'один контейнер'],
  [null, 'SQLite', 'без внешней БД'],
]

const BEFORE = [
  'Менеджер вручную переносит заказы с трёх площадок в МойСклад',
  'Остатки обновляются раз в день — товар продаётся дважды, площадка штрафует',
  'Коды «Честного знака» копируются по одному из Excel',
  'Про сломанный токен узнают, когда заказы уже просрочены',
]
const AFTER = [
  'Заказ появляется в МойСклад с резервом через 10–20 секунд',
  'Остаток на всех площадках пересчитывается сразу после продажи',
  'Отсканировали DataMatrix — код проверен и ушёл на площадку',
  'Ошибка API — сообщение в Telegram и повтор с учётом лимитов',
]

export default function Landing() {
  const code = demoCode(makeGtin(3), 7)
  const svg = dmSvg(code)
  const cis = code.split('\x1d')[0]
  return (
    <>
      <Header />
      <main>
        <section className="hero wrap">
          <div className="hero__badge hero-in" style={{ ['--i' as string]: 0 }}>
            <span className="svcs">
              <Svc s="ozon" size={22} title={false} />
              <Svc s="wb" size={22} title={false} />
              <Svc s="ym" size={22} title={false} />
            </span>
            Интеграция маркетплейсов с МойСклад
          </div>
          <h1 className="display">
            <span className="w hero-in" style={{ ['--i' as string]: 1 }}>Заказы</span> <span className="w hero-in" style={{ ['--i' as string]: 2 }}>с&nbsp;маркетплейсов —</span>{' '}
            <span className="w hero-in" style={{ ['--i' as string]: 3 }}>
              в&nbsp;<span className="grad-text">МойСклад</span>.
            </span>{' '}
            <span className="w hero-in" style={{ ['--i' as string]: 4 }}>Остатки —</span> <span className="w hero-in" style={{ ['--i' as string]: 5 }}>обратно.</span>
          </h1>
          <p className="hero__lead hero-in" style={{ ['--i' as string]: 6 }}>
            MarketSync забирает заказы Ozon, Wildberries и Яндекс Маркета, ставит резерв в МойСклад, обновляет остатки на всех площадках и передаёт коды «Честного знака». Без ручного переноса и продаж «в минус».
          </p>
          <div className="hero__cta hero-in" style={{ ['--i' as string]: 7 }}>
            <Link href="/login" className="btn btn--primary btn--lg">
              <Icon name="play" size={16} /> Открыть демо-панель
            </Link>
            <a href="#how" className="btn btn--lg">
              Как подключить
            </a>
          </div>
          <div className="hero__facts hero-in" style={{ ['--i' as string]: 8 }}>
            <div>
              <b>
                ≤20 с
              </b>
              <span>от заказа до резерва</span>
            </div>
            <div>
              <b>5</b>
              <span>сервисов в одной панели</span>
            </div>
            <div>
              <b>0</b>
              <span>ручных накладных</span>
            </div>
            <div>
              <b>24/7</b>
              <span>фоновая синхронизация</span>
            </div>
          </div>
          <HeroStage />
        </section>

        <div className="marquee" aria-label="Поддерживаемые сервисы">
          <div className="marquee__track">
            {[...MARQUEE, ...MARQUEE].map(([s, n, d], i) => (
              <span className="marquee__item" key={i} aria-hidden={i >= MARQUEE.length}>
                {s ? <Svc s={s} size={28} title={false} /> : <span className="svc" style={{ ['--s' as string]: '28px', background: 'var(--surface-3)', color: 'var(--text)' }}>{n[0]}</span>}
                <b>{n}</b> {d}
              </span>
            ))}
          </div>
        </div>

        <section className="sec wrap" id="features">
          <Reveal className="sec__head">
            <span className="eyebrow">Возможности</span>
            <h2 className="display">Всё, что раньше делал менеджер, — теперь фоном</h2>
            <p>Пять API, один цикл синхронизации и понятная панель, где видно каждый заказ, каждый остаток и каждый запрос.</p>
          </Reveal>
          <div className="bento">
            <Reveal className="b-4">
              <Spotlight className="bento-card" style={{ height: '100%', padding: 26, display: 'flex', flexDirection: 'column' }}>
                <span className="b-ico">
                  <Icon name="box" />
                </span>
                <h3>Заказы → МойСклад с резервом</h3>
                <p>Новые отправления FBS со всех площадок попадают в МойСклад заказом покупателя: контрагент, канал продаж, склад, резерв. Отмена на площадке снимает резерв.</p>
                <div className="b-viz">
                  <MiniFeed />
                </div>
              </Spotlight>
            </Reveal>
            <Reveal className="b-2" delay={0.08}>
              <Spotlight style={{ height: '100%', padding: 26, display: 'flex', flexDirection: 'column' }}>
                <span className="b-ico">
                  <Icon name="layers" />
                </span>
                <h3>Остатки без «продаж в минус»</h3>
                <p>Свободный остаток минус буфер — на каждую площадку. Отправляются только изменения, в пределах лимитов API.</p>
                <div className="b-viz">
                  <StockViz />
                </div>
              </Spotlight>
            </Reveal>
            <Reveal className="b-2" delay={0.04}>
              <Spotlight style={{ height: '100%', padding: 26, display: 'flex', flexDirection: 'column' }}>
                <span className="b-ico">
                  <Icon name="scan" />
                </span>
                <h3 id="marking">Честный знак в один скан</h3>
                <p>Сканер или камера — код разбирается, проверяется в ГИС МТ и передаётся на площадку до отгрузки.</p>
                <div className="b-viz">
                  <div className="dm-scan">
                    <span dangerouslySetInnerHTML={{ __html: svg }} style={{ display: 'block', width: '100%', height: '100%' }} />
                    <span className="dm-scan__corners">
                      <i />
                      <i />
                      <i />
                      <i />
                    </span>
                  </div>
                  <p className="code-line mono">
                    <b>01</b>
                    {cis.slice(2, 16)}
                    <b>21</b>
                    {cis.slice(18)}
                  </p>
                </div>
              </Spotlight>
            </Reveal>
            <Reveal className="b-2" delay={0.08}>
              <Spotlight style={{ height: '100%', padding: 26, display: 'flex', flexDirection: 'column' }}>
                <span className="b-ico">
                  <Icon name="activity" />
                </span>
                <h3>Журнал каждого запроса</h3>
                <p>Водопад вызовов по каждому циклу: метод, статус, время, повторы при 429 и 420.</p>
                <div className="b-viz">
                  <Waterfall />
                </div>
              </Spotlight>
            </Reveal>
            <Reveal className="b-2" delay={0.12}>
              <Spotlight style={{ height: '100%', padding: 26, display: 'flex', flexDirection: 'column' }}>
                <span className="b-ico">
                  <Icon name="bell" />
                </span>
                <h3>Telegram, когда что-то не так</h3>
                <p>Ошибки API, крупные заказы и товары, которые заканчиваются.</p>
                <div className="tg">
                  <div className="tg__msg">
                    <b>⚠️ WB: 409 при обновлении остатков</b>
                    Штрихкод 4607000100121 отклонён. Повтор через 30 с.
                    <small>14:02</small>
                  </div>
                  <div className="tg__msg">
                    <b>🛒 Крупный заказ Ozon</b>
                    OZ-18342 · 25 970 ₽ · Казань
                    <small>14:05</small>
                  </div>
                </div>
              </Spotlight>
            </Reveal>
          </div>
        </section>

        <section className="sec wrap" id="how">
          <Reveal className="sec__head">
            <span className="eyebrow">Подключение</span>
            <h2 className="display">Три шага — и работает</h2>
            <p>Без программиста на стороне магазина. Docker-контейнер или облако Amvera, данные хранятся у вас.</p>
          </Reveal>
          <Steps />
        </section>

        <section className="sec wrap">
          <Reveal className="sec__head">
            <span className="eyebrow">Результат</span>
            <h2 className="display">Было и стало</h2>
          </Reveal>
          <div className="compare">
            <Reveal>
              <div className="card is-bad" style={{ height: '100%', padding: 28 }}>
                <span className="pill pill--bad">Вручную</span>
                <ul>
                  {BEFORE.map((t) => (
                    <li key={t}>
                      <Icon name="x" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
            <Reveal delay={0.1}>
              <Spotlight className="is-good" style={{ height: '100%', padding: 28 }}>
                <span className="pill pill--ok">С MarketSync</span>
                <ul>
                  {AFTER.map((t) => (
                    <li key={t}>
                      <Icon name="check" />
                      {t}
                    </li>
                  ))}
                </ul>
              </Spotlight>
            </Reveal>
          </div>
        </section>

        <section className="sec wrap" id="api">
          <div className="api">
            <Reveal>
              <span className="eyebrow">Под капотом</span>
              <h2 className="display" style={{ fontSize: 'clamp(28px,4vw,44px)', letterSpacing: '-0.04em', marginTop: 14 }}>
                Официальные API, а не парсинг
              </h2>
              <ul>
                <li>
                  <span className="b-ico" style={{ width: 36, height: 36 }}>
                    <Icon name="zap" size={17} />
                  </span>
                  <div>
                    <b>Лимиты и повторы</b>
                    <span>Экспоненциальная задержка, Retry-After, X-Ratelimit-Retry, пачки по 100 позиций для Ozon.</span>
                  </div>
                </li>
                <li>
                  <span className="b-ico" style={{ width: 36, height: 36 }}>
                    <Icon name="shield" size={17} />
                  </span>
                  <div>
                    <b>Идемпотентность</b>
                    <span>Заказ в МойСклад ищется по externalCode до создания — дублей не будет даже после сбоя.</span>
                  </div>
                </li>
                <li>
                  <span className="b-ico" style={{ width: 36, height: 36 }}>
                    <Icon name="key" size={17} />
                  </span>
                  <div>
                    <b>Ключи под замком</b>
                    <span>AES-256-GCM в базе или переменные окружения. В журнале токены замаскированы.</span>
                  </div>
                </li>
              </ul>
            </Reveal>
            <Reveal delay={0.1}>
              <Terminal />
            </Reveal>
          </div>
        </section>

        <section className="wrap">
          <Reveal>
            <div className="cta card">
              <h2 className="display">
                Посмотрите, как это работает, <span className="grad-text">прямо сейчас</span>
              </h2>
              <p>Демо-панель с магазином NORDA: заказы приходят каждые несколько секунд, остатки и коды маркировки обновляются вживую.</p>
              <div className="hero__cta">
                <Link href="/login" className="btn btn--primary btn--lg">
                  Открыть демо <Icon name="arrowRight" size={16} />
                </Link>
                <a href="https://t.me/setchatka_glaza" className="btn btn--lg" target="_blank" rel="noopener">
                  <Icon name="send" size={16} /> Обсудить внедрение
                </a>
              </div>
            </div>
          </Reveal>
          <footer className="l-foot">
            <span>© 2026 MarketSync · сделано в студии «Сетчатка Глаза», Вологда</span>
            <span className="l-foot__links">
              <a href="https://setchatkaglaza.site" target="_blank" rel="noopener">
                setchatkaglaza.site
              </a>
              <a href="https://t.me/setchatka_glaza" target="_blank" rel="noopener">
                Telegram
              </a>
              <a href="https://github.com/SetchatkaGlaza" target="_blank" rel="noopener">
                GitHub
              </a>
            </span>
          </footer>
        </section>
      </main>
    </>
  )
}
