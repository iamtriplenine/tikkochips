import InstallBanner from '../components/InstallBanner' // TIKKO-INSTALL-V1
import { enablePush } from '../push'
import { useEffect, useRef, useState } from 'react'
import VipBadge from '../components/VipBadge'
import Orb from '../components/Orb'
import NotifBell from '../components/NotifBell'
import AdminPanel, { CodePrompt } from '../components/AdminPanel'
import Recharge from './Recharge'
import AdminFlash from '../components/AdminFlash' // TIKKO-FLASH-V3
import Withdraw from './Withdraw'
import Gift from './Gift' // TIKKO-GIFTS-V1
import Ranking from './Ranking' // TIKKO-RANK-V1
import Partner, { FlashIcon, primeSound } from './Partner' /* TIKKO-FLASH-V7 */ // TIKKO-FLASH-V1
import './PartnerButton.css' // TIKKO-PARTNER-BTN-V1
import TelegramToast from '../components/TelegramToast' // TIKKO-TGTOAST-V1
import { RechargeIcon, GiftIcon, TrophyIcon } from '../components/icons'
import { USER } from '../data'
import { fetchProducts, fetchOrders, buyProduct, getToken } from '../api'
import { CURRENCY } from '../config'

const fmt = new Intl.NumberFormat('fr-FR')
// Boutons d'action sous le solde (mêmes bulles de couleur qu'avant)
const ACTIONS = [
  { id: 'gains', label: 'Recharger', Icon: RechargeIcon },
  { id: 'partner', label: 'Partenaire', Icon: FlashIcon }, // TIKKO-FLASH-V1
  { id: 'rendement', label: 'Cadeaux', Icon: GiftIcon },
  { id: 'classement', label: 'Classement', Icon: TrophyIcon },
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

// Produits gardés en mémoire entre deux passages sur l'accueil
let productCache = null

export default function Home({ me, onUpdate }) {
  const balance = useCountUp(me?.balance ?? 0)
  const [products, setProductsState] = useState(productCache || [])
  const [loaded, setLoaded] = useState(!!productCache)
  const setProducts = (list) => {
    productCache = typeof list === 'function' ? list(productCache || []) : list
    setProductsState(productCache)
  }
  const [askCode, setAskCode] = useState(false)
  const [showRecharge, setShowRecharge] = useState(false)
  const [showWithdraw, setShowWithdraw] = useState(false)
  const [showGift, setShowGift] = useState(false)
  const [showRanking, setShowRanking] = useState(false)
  const [showPartner, setShowPartner] = useState(false)
  const [adminCode, setAdminCode] = useState('')
  const pressTimer = useRef(null)
  // TIKKO-FLASH-V3 : appui long sur Partenaire (admins)
  const [askFlash, setAskFlash] = useState(false)
  const [flashCode, setFlashCode] = useState('')
  const longPressed = useRef(false)
  const [owned, setOwned] = useState({})
  // TIKKO-TABS-V1 : onglet affiché (normaux au départ) et glissement au doigt
  const [tab, setTab] = useState('normal')
  const [slide, setSlide] = useState('')
  const touch = useRef(null)
  const showTab = (next) => {
    if (next === tab) return
    setSlide(next === 'limited' ? ' from-right' : ' from-left')
    setTab(next)
  }
  const swipeStart = (e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }
  const swipeEnd = (e) => {
    if (!touch.current) return
    const dx = e.changedTouches[0].clientX - touch.current.x
    const dy = e.changedTouches[0].clientY - touch.current.y
    touch.current = null
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) showTab(dx < 0 ? 'limited' : 'normal')
  }
  const items = products
    .filter((p) => !!p.limited === (tab === 'limited'))
    .sort((x, y) => Number(x.price) - Number(y.price))
  const [confirmId, setConfirmId] = useState(null)
  const [buyingId, setBuyingId] = useState(null)
  const [notice, setNotice] = useState(null)

  // Nombre d'achats par produit, pour appliquer la limite
  useEffect(() => {
    const token = getToken()
    if (!token) return
    fetchOrders(token)
      .then((r) => {
        const map = {}
        ;(r.orders || []).forEach((o) => {
          map[o.product_id] = (map[o.product_id] || 0) + 1
        })
        setOwned(map)
      })
      .catch(() => {})
  }, [])

  const flash = (text, ok) => {
    setNotice({ text, ok })
    setTimeout(() => setNotice(null), 2800)
  }

  // 1er appui : « Confirmer » ; 2e appui : achat
  const buy = async (p) => {
    if (confirmId !== p.id) {
      setConfirmId(p.id)
      setTimeout(() => setConfirmId((id) => (id === p.id ? null : id)), 3000)
      return
    }
    setConfirmId(null)
    setBuyingId(p.id)
    try {
      const { user } = await buyProduct(getToken(), p.id)
      onUpdate?.(user)
      setOwned((m) => ({ ...m, [p.id]: (m[p.id] || 0) + 1 }))
      flash(`${p.name} acheté. Retrouve-le dans Investir.`, true)
    } catch (err) {
      flash(err.message, false)
    } finally {
      setBuyingId(null)
    }
  }

  useEffect(() => {
    fetchProducts()
      .then((r) => setProducts(r.products || []))
      .catch(() => {})
      .finally(() => setLoaded(true))
  }, [])

  // Appui long (700 ms) sur le nom => demande du code admin
  const startPress = () => {
    clearTimeout(pressTimer.current)
    if (!me?.isAdmin) return // TIKKO-ADMINPHONE-V1
    pressTimer.current = setTimeout(() => setAskCode(true), 700)
  }
  const endPress = () => clearTimeout(pressTimer.current)
  const startFlashPress = () => {
    clearTimeout(pressTimer.current)
    longPressed.current = false
    if (!me?.isAdmin) return
    pressTimer.current = setTimeout(() => {
      longPressed.current = true
      setAskFlash(true)
    }, 700)
  }

  return (
    <main className="page home">
      <TelegramToast />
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
          >{me?.name ?? USER.name}{me?.badge && <VipBadge />}</h1>
        </div>
        <NotifBell onAction={(a) => (a === 'withdrawals' ? setShowWithdraw(true) : setShowRecharge(true))} />
      </header>

      <section className="bal-row">
        <div className="bal-box">
          <span className="bal-label">Solde total</span>
          <strong className="bal-amount">{fmt.format(balance)}<small>{CURRENCY}</small></strong>
          <span className="bal-tag"><span className="bal-spin" aria-hidden="true" />En vérification</span>
        </div>
        <div className="bal-box bal-box-wd">
          <span className="bal-label">Solde retirable</span>
          <strong className="bal-amount">{fmt.format(me?.wdBalance ?? 0)}<small>{CURRENCY}</small></strong>
          <button type="button" className="bal-btn" onClick={() => { enablePush(); setShowWithdraw(true) }}>Retirer</button>
        </div>
      </section>

      <section className="stats">
        {ACTIONS.map(({ id, label, Icon }) => (
          <button
            type="button"
            className="stat stat-action"
            key={id}
            {...(id === 'partner' ? {
              onPointerDown: startFlashPress,
              onPointerUp: endPress,
              onPointerLeave: endPress,
              onPointerCancel: endPress,
              onContextMenu: (e) => e.preventDefault(),
            } : {})}
            onClick={id === 'gains' ? () => setShowRecharge(true) : id === 'partner' ? () => { if (!longPressed.current) { primeSound(); setShowPartner(true) } } : id === 'rendement' ? () => setShowGift(true) : id === 'classement' ? () => setShowRanking(true) : undefined}
          >
            <span className={`stat-bubble stat-${id}`}>
              <Icon width={26} height={26} />
            </span>
            <strong>{label}</strong>
          </button>
        ))}
      </section>

      <InstallBanner />

      <section className="list product-tabs" onTouchStart={swipeStart} onTouchEnd={swipeEnd}>
        <div className="product-kinds">
          <button type="button" className={tab === 'normal' ? 'is-on' : ''} aria-pressed={tab === 'normal'} onClick={() => showTab('normal')}>Produits normaux</button>
          <button type="button" className={tab === 'limited' ? 'is-on' : ''} aria-pressed={tab === 'limited'} onClick={() => showTab('limited')}>Produits limités</button>
        </div>
        <div className={`product-pane${slide}`} key={tab}>
          {!loaded ? (
            <p className="muted small">Chargement…</p>
          ) : items.length === 0 ? (
            <p className="muted small">{tab === 'limited' ? 'Aucun produit limité pour le moment.' : 'Aucun produit pour le moment.'}</p>
          ) : (
          <div className="product-grid">
            {items.map((p) => (
              <article className={`product-card${p.available === false ? ' is-unavailable' : ''}`} key={p.id}>
                {p.limited && <span className="limited-badge">Produit limité</span>}
                <img src={p.image} alt={p.name} loading="lazy" />
                <div className="product-info">
                  <strong>{p.name}</strong>
                  <span className="product-price">
                    {fmt.format(p.price)}
                    {CURRENCY}
                  </span>
                  <dl className="product-details">
                    {Number(p.reward_days) > 0 && Number(p.reward_daily_points) > 0 && (
                      <>
                        <div className="product-reward-line">
                          <dt>Revenu quotidien :</dt> <dd>{fmt.format(Number(p.reward_daily_points))} FCFA / jour</dd>
                        </div>
                        <div className="product-reward-line">
                          <dt>Durée :</dt> <dd>{fmt.format(Number(p.reward_days))} jours</dd>
                        </div>
                        <div className="product-reward-total">
                          <dt>Gain total potentiel :</dt> <dd>{fmt.format(Number(p.reward_days) * Number(p.reward_daily_points))} FCFA</dd>
                        </div>
                      </>
                    )}
                    <div>
                      <dt>Limite :</dt> <dd>{p.max_per_user ?? 1} par personne</dd>
                    </div>
                  </dl>
                  {p.available === false ? (
                    <button type="button" className="buy-btn is-done" disabled>
                      Indisponible
                    </button>
                  ) : (owned[p.id] || 0) >= (p.max_per_user ?? 1) ? (
                    <button type="button" className="buy-btn is-done" disabled>
                      Épuisé
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={`buy-btn${confirmId === p.id ? ' is-confirm' : ''}`}
                      data-track={`Acheter ${p.name}`}
                      disabled={buyingId === p.id}
                      onClick={() => buy(p)}
                    >
                      {buyingId === p.id ? 'Achat…' : confirmId === p.id ? 'Confirmer' : 'Acheter'}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
          )}
        </div>
      </section>

      {notice && <div className={`toast ${notice.ok ? 'is-ok' : 'is-ko'}`}>{notice.text}</div>}
      {showWithdraw && <Withdraw me={me} onUpdate={onUpdate} onClose={() => setShowWithdraw(false)} />}
      {showRecharge && <Recharge onClose={() => setShowRecharge(false)} />}
      {showGift && <Gift onUpdate={onUpdate} onClose={() => setShowGift(false)} />}
      {showPartner && <Partner onClose={() => setShowPartner(false)} />}
      {showRanking && <Ranking onClose={() => setShowRanking(false)} />}
      {askFlash && (
        <CodePrompt onClose={() => setAskFlash(false)} onSuccess={(code) => { setAskFlash(false); setFlashCode(code) }} />
      )}
      {flashCode && <AdminFlash code={flashCode} onClose={() => setFlashCode('')} />}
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
