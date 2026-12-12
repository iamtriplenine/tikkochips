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

      <section className="owned-list">
        {orders?.map((o) => (
          <article className="owned-card" key={o.id}>
            {o.image && <img src={o.image} alt={o.name} loading="lazy" />}
            <div className="owned-info">
              <div className="owned-head">
                <strong>{o.name}</strong>
                <span className="product-price">
                  {fmt.format(o.price)}
                  {CURRENCY}
                </span>
              </div>
              <dl className="product-details owned-details">
                <div>
                  <dt>Acheté le :</dt> <dd>{dateFr.format(new Date(o.created_at))}</dd>
                </div>
                {Number(o.reward_days) > 0 && Number(o.reward_daily_points) > 0 && (() => {
                  const totalDays = Number(o.reward_days)
                  const dailyPoints = Number(o.reward_daily_points)
                  const paidDays = Math.min(totalDays, Number(o.paid_days) || 0)
                  const remainingDays = Math.max(0, totalDays - paidDays)
                  const startedAt = new Date(o.created_at).getTime()
                  const elapsedMs = Math.max(0, now - startedAt)
                  const currentCycleProgress = paidDays >= totalDays ? 0 : Math.min(1, Math.max(0, (elapsedMs - paidDays * DAY_MS) / DAY_MS))
                  const progress = paidDays >= totalDays ? 100 : Math.min(100, ((paidDays + currentCycleProgress) / totalDays) * 100)
                  const earned = paidDays * dailyPoints
                  const total = totalDays * dailyPoints
                  const nextPayoutMs = Math.max(0, startedAt + (paidDays + 1) * DAY_MS - now)
                  const hours = Math.floor(nextPayoutMs / 3600000)
                  const minutes = Math.floor((nextPayoutMs % 3600000) / 60000)
                  return (
                    <div className="reward-progress">
                      <div className="reward-progress-head"><strong>Progression des revenus</strong><span>{paidDays}/{totalDays} jours payés</span></div>
                      <div className="reward-track" role="progressbar" aria-label="Progression des revenus quotidien" aria-valuenow={Math.round(progress)} aria-valuemin="0" aria-valuemax="100"><span style={{ width: `${progress}%` }} /></div>
                      <div className="reward-progress-foot"><span>{fmt.format(earned)} / {fmt.format(total)} FCFA reçus</span><span>{remainingDays === 0 ? 'Bonus terminé' : `${remainingDays} jour(s) à recevoir`}</span></div>
                      <div className="reward-progress-rate">+{fmt.format(dailyPoints)} FCFA toutes les 24 h</div>
                      {remainingDays > 0 && (() => {
                        const pct = Math.round(currentCycleProgress * 100)
                        const secs = Math.floor((nextPayoutMs % 60000) / 1000)
                        const hue = Math.round(currentCycleProgress * 120) // TIKKO-BAR24-V1 : rouge > orange > jaune > vert
                        return (
                          <div className="reward-cycle">
                            <div className="reward-progress-head"><strong>Prochain gain (24 h)</strong><span>{pct}%</span></div>
                            <div className="reward-track" role="progressbar" aria-label="Progression des 24 heures" aria-valuenow={pct} aria-valuemin="0" aria-valuemax="100"><span style={{ width: `${pct}%`, background: `hsl(${hue} 85% 50%)` }} /></div>
                            <div className="reward-cycle-count">{nextPayoutMs > 0 ? `Dans ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}` : 'Versement en cours…'}</div>
                          </div>
                        )
                      })()}
                    </div>
                  )
                })()}
              </dl>
            </div>
          </article>
        ))}
      </section>
    </main>
  )
}
