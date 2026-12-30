import { useEffect, useState } from 'react'
import { fetchOrders } from '../api'
import { BoxIcon } from '../components/icons'
import { CURRENCY } from '../config'

const fmt = new Intl.NumberFormat('fr-FR')
const dateFr = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
const DAY_MS = 24 * 60 * 60 * 1000

export default function Invest({ token }) {
  const [orders, setOrders] = useState(null)
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    let active = true
    const refresh = () => fetchOrders(token)
      .then((r) => { if (active) setOrders(r.orders || []) })
      .catch((e) => { if (active) setError(e.message) })
    refresh()
    const timer = window.setInterval(refresh, 60000)
    const clock = window.setInterval(() => setNow(Date.now()), 1000)
    return () => { active = false; window.clearInterval(timer); window.clearInterval(clock) }
  }, [token])

  return (
    <main className="page invest">
      <header className="topbar">
        <h1 className="topbar-name">Mes produits</h1>
      </header>

      {error && <p className="admin-error">{error}</p>}
      {!orders && !error && <p className="muted small">Chargement…</p>}
      {orders?.length === 0 && (
        <div className="admin-empty">
          <BoxIcon width={34} height={34} />
          <p className="muted small">Tu n’as encore acheté aucun produit.</p>
        </div>
      )}

      {orders?.length > 0 && (
        <div className="iv-hero">
          <div><strong>{orders.length}</strong><span>Produits</span></div>
          <div><strong>{fmt.format(orders.reduce((t, o) => t + (Number(o.paid_days) || 0) * (Number(o.reward_daily_points) || 0), 0))}</strong><span>FCFA reçus</span></div>
        </div>
      )}
      <section className="iv-list">
        {orders?.map((o) => {
          const days = Number(o.reward_days) || 0
          const daily = Number(o.reward_daily_points) || 0
          const paid = Math.min(days, Number(o.paid_days) || 0)
          const done = days > 0 && paid >= days
          const start = new Date(o.created_at).getTime()
          const cycle = done || !days ? 0 : Math.min(1, Math.max(0, (now - start - paid * DAY_MS) / DAY_MS))
          const left = Math.max(0, start + (paid + 1) * DAY_MS - now)
          const clock = [left / 3600000, (left % 3600000) / 60000, (left % 60000) / 1000].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':')
          return (
            <article className="iv-card" key={o.id}>
              <header>
                <div className="iv-ring" style={{ '--p': `${days ? ((paid + cycle) / days) * 100 : 0}%` }}>
                  {o.image && <img src={o.image} alt="" loading="lazy" />}
                </div>
                <div>
                  <strong>{o.name}</strong>
                  <span>{fmt.format(o.price)}{CURRENCY} · {dateFr.format(new Date(o.created_at))}</span>
                </div>
              </header>
              {days > 0 && daily > 0 && (
                <>
                  <div className="iv-clock">
                    <span>{done ? 'Bonus terminé' : 'Prochain gain dans'}</span>
                    <strong>{done ? '✓' : left > 0 ? clock : 'Bientôt'}</strong>
                  </div>
                  <footer>
                    <div><span>Par jour</span><strong>+{fmt.format(daily)}</strong></div>
                    <div><span>Jours</span><strong>{paid}/{days}</strong></div>
                    <div><span>Reçu</span><strong>{fmt.format(paid * daily)}</strong></div>
                  </footer>
                </>
              )}
            </article>
          )
        })}
      </section>
    </main>
  )
}
