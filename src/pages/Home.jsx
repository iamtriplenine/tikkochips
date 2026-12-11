import { useEffect, useRef, useState } from 'react'
import Orb from '../components/Orb'
import AdminPanel, { CodePrompt } from '../components/AdminPanel'
import Recharge from './Recharge'
import { BellIcon, RechargeIcon, WithdrawIcon, GiftIcon } from '../components/icons'
import { USER } from '../data'
import { fetchProducts } from '../api'
import { CURRENCY } from '../config'

const fmt = new Intl.NumberFormat('fr-FR')
// Boutons d'action sous le solde (mêmes bulles de couleur qu'avant)
const ACTIONS = [
  { id: 'gains', label: 'Recharger', Icon: RechargeIcon },
  { id: 'investi', label: 'Retrait', Icon: WithdrawIcon },
  { id: 'rendement', label: 'Cadeaux', Icon: GiftIcon },
]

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
  const [products, setProducts] = useState([])
  const [askCode, setAskCode] = useState(false)
  const [showRecharge, setShowRecharge] = useState(false)
  const [adminCode, setAdminCode] = useState('')
  const pressTimer = useRef(null)

  useEffect(() => {
    fetchProducts()
      .then((r) => setProducts(r.products || []))
      .catch(() => {})
  }, [])

  // Appui long (700 ms) sur le nom => demande du code admin
  const startPress = () => {
    clearTimeout(pressTimer.current)
    pressTimer.current = setTimeout(() => setAskCode(true), 700)
  }
  const endPress = () => clearTimeout(pressTimer.current)

  return (
    <main className="page home">
      <header className="topbar">
        <div>
          <p className="muted small">Bonjour,</p>
          <h1
            className="topbar-name no-select"
            onPointerDown={startPress}
            onPointerUp={endPress}
            onPointerLeave={endPress}
            onPointerCancel={endPress}
            onContextMenu={(e) => e.preventDefault()}
          >{me?.name ?? USER.name}</h1>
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
        {ACTIONS.map(({ id, label, Icon }) => (
          <button
            type="button"
            className="stat stat-action"
            key={id}
            onClick={id === 'gains' ? () => setShowRecharge(true) : undefined}
          >
            <span className={`stat-bubble stat-${id}`}>
              <Icon width={26} height={26} />
            </span>
            <strong>{label}</strong>
          </button>
        ))}
      </section>

      <section className="list">
        <h2 className="section-title">Produits</h2>
        {products.length === 0 ? (
          <p className="muted small">Aucun produit pour le moment.</p>
        ) : (
          <div className="product-grid">
            {products.map((p) => (
              <article className="product-card" key={p.id}>
                <img src={p.image} alt={p.name} loading="lazy" />
                <div className="product-info">
                  <strong>{p.name}</strong>
                  <span className="product-price">
                    {fmt.format(p.price)}
                    {CURRENCY}
                  </span>
                  <dl className="product-details">
                    {p.flavor && (
                      <div>
                        <dt>Saveur :</dt> <dd>{p.flavor}</dd>
                      </div>
                    )}
                    {p.expiry && (
                      <div>
                        <dt>Péremption :</dt> <dd>{p.expiry.split('-').reverse().join('/')}</dd>
                      </div>
                    )}
                    {p.origin && (
                      <div>
                        <dt>Origine :</dt> <dd>{p.origin}</dd>
                      </div>
                    )}
                    <div>
                      <dt>Limite :</dt> <dd>{p.max_per_user ?? 1} par personne</dd>
                    </div>
                  </dl>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {showRecharge && <Recharge onClose={() => setShowRecharge(false)} />}
      {askCode && (
        <CodePrompt
          onClose={() => setAskCode(false)}
          onSuccess={(code) => {
            setAskCode(false)
            setAdminCode(code)
          }}
        />
      )}
      {adminCode && (
        <AdminPanel code={adminCode} products={products} onChange={setProducts} onClose={() => setAdminCode('')} />
      )}
    </main>
  )
}
