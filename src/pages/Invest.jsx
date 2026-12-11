import { useEffect, useState } from 'react'
import { fetchOrders } from '../api'
import { BoxIcon } from '../components/icons'
import { CURRENCY } from '../config'

const fmt = new Intl.NumberFormat('fr-FR')
const dateFr = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
const fmt = new Intl.NumberFormat('fr-FR')

export default function Invest({ token }) {
  const [orders, setOrders] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetchOrders(token)
      .then((r) => setOrders(r.orders || []))
      .catch((e) => setError(e.message))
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
                {o.flavor && (
                  <div>
                    <dt>Saveur :</dt> <dd>{o.flavor}</dd>
                  </div>
                )}
                {o.expiry && (
                  <div>
                    <dt>Péremption :</dt> <dd>{o.expiry}</dd>
                  </div>
                )}
                {o.origin && (
                  <div>
                    <dt>Origine :</dt> <dd>{o.origin}</dd>
                  </div>
                )}
                {o.reward_days > 0 && (
                  <div className="reward-progress">
                    <div className="reward-progress-head"><strong>Bonus quotidien</strong><span>{o.paid_days}/{o.reward_days} jours</span></div>
                    <div className="reward-track"><span style={{ width: `${Math.min(100, (o.paid_days / o.reward_days) * 100)}%` }} /></div>
                    <div className="reward-progress-foot"><span>{fmt.format(o.paid_days * o.reward_daily_points)} points reçus</span><span>{o.paid_days >= o.reward_days ? 'Terminé' : `${o.reward_daily_points} point(s) / 24 h`}</span></div>
                  </div>
                )}
              </dl>
            </div>
          </article>
        ))}
      </section>
    </main>
  )
}
