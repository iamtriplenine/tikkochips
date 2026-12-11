import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { adminCheck, adminAddProduct, adminDeleteProduct, adminStats, adminUsers } from '../api'
import { BoxIcon, ChartIcon, CloseIcon, ImageIcon, PlusIcon, TeamIcon, TrashIcon, WalletIcon } from './icons'
import { CURRENCY } from '../config'

const fmt = new Intl.NumberFormat('fr-FR')
const money = (n) => `${fmt.format(n || 0)}${CURRENCY}`
const dateFr = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })

// Onglets du panel : ajouter une entrée ici pour une nouvelle fonction
const TABS = [
  { id: 'stats', label: 'Stats', Icon: ChartIcon },
  { id: 'products', label: 'Produits', Icon: BoxIcon },
  { id: 'users', label: 'Utilisateurs', Icon: TeamIcon },
  { id: 'deposits', label: 'Dépôts', Icon: WalletIcon },
]

// Réduit l'image (700 px max, JPEG) pour qu'elle reste légère en base
function compressImage(file, max = 700) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Lecture de l’image impossible.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Image illisible.'))
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.82))
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

export function CodePrompt({ onClose, onSuccess }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await adminCheck(code)
      onSuccess(code)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  // Rendu directement dans <body> : rien du site ne peut le décaler ou passer devant
  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <form className="sheet glass code-sheet" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2 className="section-title">Code administrateur</h2>
        <input
          className="field"
          type="password"
          inputMode="numeric"
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="••••"
        />
        {error && <p className="admin-error">{error}</p>}
        <button className="btn-primary" disabled={busy || !code}>
          {busy ? 'Vérification…' : 'Valider'}
        </button>
      </form>
    </div>,
    document.body,
  )
}

/* ---------- Onglet Statistiques ---------- */
function StatsTab({ code }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    adminStats(code).then(setData).catch((e) => setError(e.message))
  }, [code])

  if (error) return <p className="admin-error">{error}</p>
  if (!data) return <p className="muted small">Chargement…</p>

  const t = data.totals
  const cards = [
    ['Visites aujourd’hui', t.visits_today],
    ['Visites 7 jours', t.visits_week],
    ['Inscrits', t.users_total],
    ['Inscrits aujourd’hui', t.users_today],
    ['Inscrits par parrainage', t.users_referred],
    ['Produits', t.products_total],
  ]
  const maxDay = Math.max(1, ...data.days.map((d) => d.visits))
  const maxTap = Math.max(1, ...data.taps.map((d) => d.count))

  return (
    <>
      <div className="admin-kpis">
        {cards.map(([label, value]) => (
          <div className="admin-kpi" key={label}>
            <strong>{fmt.format(value)}</strong>
            <span className="muted small">{label}</span>
          </div>
        ))}
      </div>

      <h3 className="admin-sub">Visites des 7 derniers jours</h3>
      <div className="admin-bars">
        {data.days.map((d) => (
          <div className="admin-bar" key={d.day}>
            <span className="muted small">{d.visits}</span>
            <i style={{ height: `${(d.visits / maxDay) * 100}%` }} />
            <span className="muted small">{d.day.slice(8)}</span>
          </div>
        ))}
      </div>

      <h3 className="admin-sub">Zones les plus touchées (7 jours)</h3>
      {data.taps.length === 0 && <p className="muted small">Pas encore de données.</p>}
      <div className="admin-taps">
        {data.taps.map((tap) => (
          <div className="admin-tap" key={tap.target}>
            <span className="admin-tap-label">{tap.target}</span>
            <span className="admin-tap-track">
              <i style={{ width: `${(tap.count / maxTap) * 100}%` }} />
            </span>
            <strong>{tap.count}</strong>
          </div>
        ))}
      </div>
    </>
  )
}

/* ---------- Onglet Produits ---------- */
function ProductsTab({ code, products, onChange }) {
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [image, setImage] = useState('')
  const [flavor, setFlavor] = useState('')
  const [expiry, setExpiry] = useState('')
  const [origin, setOrigin] = useState('')
  const [maxPerUser, setMaxPerUser] = useState('1')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      setImage(await compressImage(file))
    } catch (err) {
      setError(err.message)
    }
  }

  const add = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { product } = await adminAddProduct(code, { name, price, image, flavor, expiry, origin, maxPerUser })
      onChange([product, ...products])
      setName('')
      setPrice('')
      setImage('')
      setFlavor('')
      setExpiry('')
      setOrigin('')
      setMaxPerUser('1')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async (id) => {
    try {
      await adminDeleteProduct(code, id)
      onChange(products.filter((p) => p.id !== id))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <>
      <form className="admin-form" onSubmit={add}>
        <label className="admin-photo">
          {image ? <img src={image} alt="" /> : <ImageIcon width={34} height={34} />}
          <span className="muted small">{image ? 'Changer la photo' : 'Ajouter une photo'}</span>
          <input type="file" accept="image/*" hidden onChange={pick} />
        </label>
        <input className="field" placeholder="Nom du produit" value={name} onChange={(e) => setName(e.target.value)} />
        <input
          className="field"
          placeholder={`Prix (${CURRENCY.trim()})`}
          inputMode="numeric"
          value={price}
          onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))}
        />
        <input className="field" placeholder="Saveur" value={flavor} onChange={(e) => setFlavor(e.target.value)} />
        <label className="admin-label">
          <span className="muted small">Date de péremption</span>
          <input className="field" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
        </label>
        <input className="field" placeholder="Pays d’origine" value={origin} onChange={(e) => setOrigin(e.target.value)} />
        <label className="admin-label">
          <span className="muted small">Limite d’achat par personne</span>
          <input
            className="field"
            inputMode="numeric"
            value={maxPerUser}
            onChange={(e) => setMaxPerUser(e.target.value.replace(/\D/g, ''))}
          />
        </label>
        {error && <p className="admin-error">{error}</p>}
        <button className="btn-primary" disabled={busy || !name || !price || !image || !flavor || !expiry || !origin}>
          <PlusIcon width={18} height={18} /> {busy ? 'Ajout…' : 'Ajouter le produit'}
        </button>
      </form>

      <h3 className="admin-sub">Produits en ligne ({products.length})</h3>
      <div className="admin-list">
        {products.map((p) => (
          <div className="admin-item" key={p.id}>
            <img src={p.image} alt="" />
            <span className="row-text">
              <strong>{p.name}</strong>
              <span className="muted small">{money(p.price)}</span>
            </span>
            <button type="button" className="icon-btn" aria-label="Supprimer" onClick={() => remove(p.id)}>
              <TrashIcon width={18} height={18} />
            </button>
          </div>
        ))}
      </div>
    </>
  )
}

/* ---------- Onglet Utilisateurs ---------- */
function UsersTab({ code }) {
  const [users, setUsers] = useState(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')

  useEffect(() => {
    adminUsers(code)
      .then((r) => setUsers(r.users))
      .catch((e) => setError(e.message))
  }, [code])

  if (error) return <p className="admin-error">{error}</p>
  if (!users) return <p className="muted small">Chargement…</p>

  const needle = q.trim().toLowerCase()
  const shown = needle
    ? users.filter((u) => `${u.name} ${u.contact}`.toLowerCase().includes(needle))
    : users

  return (
    <>
      <input className="field" placeholder="Rechercher un nom ou un numéro" value={q} onChange={(e) => setQ(e.target.value)} />
      <h3 className="admin-sub">Inscrits ({shown.length})</h3>
      <div className="admin-list">
        {shown.map((u) => (
          <div className="admin-user" key={u.id}>
            <div className="admin-user-top">
              <strong>{u.name}</strong>
              <span className="muted small">{dateFr.format(new Date(u.created_at))}</span>
            </div>
            <a className="admin-user-phone" href={`tel:${u.contact}`}>
              {u.contact}
            </a>
            <div className="admin-user-meta muted small">
              <span>Solde : {money(u.balance)}</span>
              <span>Filleuls : {u.referrals}</span>
              {u.parent_name && <span>Parrain : {u.parent_name}</span>}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

/* ---------- Onglet Dépôts (prêt à recevoir la validation) ---------- */
function DepositsTab() {
  return (
    <div className="admin-empty">
      <WalletIcon width={34} height={34} />
      <p className="muted small">Les dépôts en attente de validation apparaîtront ici dès que la recharge sera branchée.</p>
    </div>
  )
}

export default function AdminPanel({ code, products, onChange, onClose }) {
  const [tab, setTab] = useState('stats')

  // Bloque le défilement de la page derrière le panel
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  return createPortal(
    <div className="admin-screen">
      <header className="admin-top">
        <div className="admin-head">
          <h2 className="section-title">Panel administrateur</h2>
          <button type="button" className="icon-btn" aria-label="Fermer" onClick={onClose}>
            <CloseIcon width={20} height={20} />
          </button>
        </div>
        <nav className="admin-tabs">
          {TABS.map(({ id, label, Icon }) => (
            <button
              type="button"
              key={id}
              className={`admin-tab${tab === id ? ' is-active' : ''}`}
              onClick={() => setTab(id)}
            >
              <Icon width={18} height={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </header>

      <div className="admin-body">
        {tab === 'stats' && <StatsTab code={code} />}
        {tab === 'products' && <ProductsTab code={code} products={products} onChange={onChange} />}
        {tab === 'users' && <UsersTab code={code} />}
        {tab === 'deposits' && <DepositsTab />}
      </div>
    </div>,
    document.body,
  )
}
