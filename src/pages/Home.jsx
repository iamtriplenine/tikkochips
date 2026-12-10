import { useEffect, useState } from 'react'
import Orb from '../components/Orb'
import { BellIcon, ChevronIcon, TrendIcon, CoinsIcon, PercentIcon, ChipIcon } from '../components/icons'
import { STATS, INVESTMENTS, USER } from '../data'
import { CURRENCY } from '../config'

const fmt = new Intl.NumberFormat('fr-FR')
const STAT_ICONS = { trend: TrendIcon, coins: CoinsIcon, percent: PercentIcon }

function useCountUp(target, ms = 1000) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setValue(target)
      return
    }
    let raf
    const start = performance.now()
    const tick = (now) => {
      const p = Math.min((now - start) / ms, 1)
      setValue(Math.round(target * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return value
}

export default function Home({ me }) {
  const balance = useCountUp(me?.balance ?? 0)

  return (
    <main className="page home">
      <header className="topbar">
        <div>
          <p className="muted small">Bonjour,</p>
          <h1 className="topbar-name">{me?.name ?? USER.name}</h1>
        </div>
        <button type="button" className="icon-btn" aria-label="Notifications">
          <BellIcon width={22} height={22} />
          <span className="dot" />
        </button>
      </header>

      <section className="orb-wrap">
        <Orb size={290} inner={88}>
          <span className="orb-label">Solde total</span>
          <span className="orb-amount">
            {fmt.format(balance)}
            <small>{CURRENCY}</small>
          </span>
        </Orb>
      </section>

      <section className="stats">
        {STATS.map(({ id, label, value, icon }) => {
          const Icon = STAT_ICONS[icon]
          return (
            <div className="stat" key={id}>
              <span className={`stat-bubble stat-${id}`}>
                <Icon width={26} height={26} />
              </span>
              <strong>
                {fmt.format(value)}
                {CURRENCY}
              </strong>
              <span className="muted small">{label}</span>
            </div>
          )
        })}
      </section>

      <section className="list">
        <h2 className="section-title">Mes investissements</h2>
        {INVESTMENTS.map((it) => (
          <button type="button" className="row" key={it.id}>
            <span className={`tile tile-${it.hue}`}>
              <ChipIcon width={26} height={26} />
            </span>
            <span className="row-text">
              <strong>{it.name}</strong>
              <span className="muted small">
                {fmt.format(it.amount)}
                {CURRENCY} · {it.sub}
              </span>
            </span>
            <ChevronIcon width={20} height={20} className="row-chevron" />
          </button>
        ))}
      </section>
    </main>
  )
}
