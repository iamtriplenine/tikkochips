import PushStatusCard from './AdminPushStatus' // TIKKO-PUSHASK-V1
import UserPush from './AdminUserPush' // TIKKO-USERFOLD-V1
import AdminPushSwitch from './AdminPushSwitch' // TIKKO-ADMINALERT-V1
import Cleanup from './AdminCleanup' // TIKKO-CLEANUP-V1
import UserPicker from './UserPicker' // TIKKO-PICKER-V1
import GiftSender from './AdminGiftSend' // TIKKO-GIFTSEND-V1
import OnlineNow from './AdminOnline' // TIKKO-ONLINE-V1
import PushTab from './AdminPush' // TIKKO-PUSHADMIN-V1
import { useEffect, useState, useRef } from 'react'
import VipBadge from './VipBadge'
import { createPortal } from 'react-dom'
import './AdminDeposit.css' // TIKKO-DEPSAFE-V1
import {
  adminCheck,
  adminAddProduct,
  adminDeleteProduct,
  adminToggleProduct,
  adminStats,
  adminUsers,
  adminOnline,
  adminUserDetail,
  adminResetWdPin,
  adminDeleteUser,
  notifImageUrl,
  adminSetBadge,
  adminLogoutUser,
  adminDeleteScheduledNotification,
  adminLaunchWithdrawal,
  adminAdjustBalance,
  adminSweepBalances,
  adminSetPassword,
  adminTransferBalance,
  adminDeleteOrder,
  adminDeleteRecords,
  adminDeposits,
  adminDecideDeposit,
  adminSettings,
  adminWithdrawals,
  adminDecideWithdrawal,
  adminGifts,
  adminSaveGift,
  adminToggleGift,
  adminDeleteGift,
  adminGiftTelegram,
  adminNotifications,
  adminSendNotification,
  adminDeleteNotification,
} from '../api'
import {
  BellIcon,
  BoxIcon,
  GiftIcon,
  ChartIcon,
  CheckIcon,
  CloseIcon,
  ImageIcon,
  PlusIcon,
  SettingsIcon,
  TeamIcon,
  TrashIcon,
  WalletIcon,
  WithdrawIcon,
} from './icons'
import { CURRENCY } from '../config'
import TelegramIcon from './TelegramIcon'
import { ChatIcon } from './icons'
import AdminSupport from './AdminSupport' // TIKKO-SUPPORT-V1

const fmt = new Intl.NumberFormat('fr-FR')
const money = (n) => `${fmt.format(n || 0)}${CURRENCY}`
const dateFr = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

// Onglets du panel : ajouter une entrée ici pour une nouvelle fonction
// TIKKO-ADMINGROUPS-V1 : onglets regroupes, avec sections
const TABS = [
  { id: 'people', label: 'Utilisateurs', Icon: TeamIcon, subs: [['users', 'Utilisateurs'], ['stats', 'Stats']] },
  { id: 'products', label: 'Produits', Icon: BoxIcon },
  { id: 'money', label: 'Transactions', Icon: WalletIcon, subs: [['deposits', 'Dépôts'], ['withdrawals', 'Retraits']] },
  { id: 'gifts', label: 'Cadeaux', Icon: GiftIcon },
  { id: 'messages', label: 'Push', Icon: BellIcon, subs: [['push', 'Push seul'], ['notifs', 'Notification']] },
  { id: 'support', label: 'Assistance', Icon: ChatIcon },
  { id: 'settings', label: 'Paiement', Icon: SettingsIcon },
]

// Réduit l'image (700 px max, JPEG) pour qu'elle reste légère en base
export function compressImage(file, max = 700) {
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

export function CodePrompt({ onClose, onSuccess, className = '' }) {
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
    <div className={`sheet-backdrop ${className}`} onClick={onClose}>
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
      <OnlineNow code={code} />
      <div className="admin-kpis">
        {cards.map(([label, value]) => (
          <div className="admin-kpi" key={label}>
            <strong>{fmt.format(value)}</strong>
            <span className="muted small">{label}</span>
          </div>
        ))}
      </div>

      {data.sessions && (
        <>
          <h3 className="admin-sub">Sessions déconnectées</h3>
          <div className="admin-kpis">
            <div className="admin-kpi ss-off"><strong>{fmt.format(data.sessions.off)}</strong><span className="muted small">Déconnectés, pas encore revenus</span></div>
            <div className="admin-kpi ss-back"><strong>{fmt.format(data.sessions.back)}</strong><span className="muted small">Reconnectés après déconnexion</span></div>
          </div>
          {data.sessions.back_list.length > 0 && <p className="muted small">Reconnectés via la page de connexion :</p>}
          {data.sessions.back_list.map((x) => (
            <div className="ud-row" key={x.id}>
              <div>
                <strong>{x.name}</strong>
                <div className="muted small">{x.contact}</div>
              </div>
              <span className="small">Déconnecté {dateFr.format(new Date(x.logged_out_at))}<br />Reconnecté {dateFr.format(new Date(x.relogin_at))}</span>
            </div>
          ))}
          {data.sessions.off_list.length > 0 && <p className="muted small">Toujours déconnectés :</p>}
          {data.sessions.off_list.map((x) => (
            <div className="ud-row" key={x.id}>
              <div>
                <strong>{x.name}</strong>
                <div className="muted small">{x.contact}</div>
              </div>
              <span className="small">Déconnecté {dateFr.format(new Date(x.logged_out_at))}</span>
            </div>
          ))}
        </>
      )}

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
  const [maxPerUser, setMaxPerUser] = useState('1')
  const [rewardDays, setRewardDays] = useState('0')
  const [rewardDailyPoints, setRewardDailyPoints] = useState('0')
  const [available, setAvailable] = useState(true)
  const [confirmDel, setConfirmDel] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [limited, setLimited] = useState(true)
  const shown = products.filter((p) => !!p.limited === limited)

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
      const { product } = await adminAddProduct(code, { name, price, image, maxPerUser, rewardDays, rewardDailyPoints, available, limited })
      onChange([product, ...products])
      setName('')
      setPrice('')
      setImage('')
      setMaxPerUser('1')
      setRewardDays('0')
      setRewardDailyPoints('0')
      setAvailable(true)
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

  const toggle = async (p) => {
    const next = p.available === false
    try {
      await adminToggleProduct(code, p.id, next)
      onChange(products.map((x) => (x.id === p.id ? { ...x, available: next } : x)))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <>
      <div className="product-kinds">
        {[true, false].map((kind) => (
          <button key={String(kind)} type="button" className={limited === kind ? 'is-on' : ''} disabled={busy} onClick={() => setLimited(kind)}>
            {kind ? 'Produits limités' : 'Produits normaux'} ({products.filter((p) => !!p.limited === kind).length})
          </button>
        ))}
      </div>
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
        <label className="admin-label">
          <span className="muted small">Revenu quotidien (FCFA)</span>
          <input className="field" inputMode="numeric" placeholder="Ex. : 500 FCFA par jour" value={rewardDailyPoints} onChange={(e) => setRewardDailyPoints(e.target.value.replace(/\D/g, ''))} />
        </label>
        <label className="admin-label">
          <span className="muted small">Durée du bonus (nombre de jours, 0 = désactivé)</span>
          <input className="field" inputMode="numeric" value={rewardDays} onChange={(e) => setRewardDays(e.target.value.replace(/\D/g, ''))} />
        </label>
        <label className="admin-label">
          <span className="muted small">Limite d’achat par personne</span>
          <input
            className="field"
            inputMode="numeric"
            value={maxPerUser}
            onChange={(e) => setMaxPerUser(e.target.value.replace(/\D/g, ''))}
          />
        </label>
        <label className="admin-switch">
          <input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} />
          <span>{available ? 'Disponible à la vente' : 'Indisponible pour l’instant (grisé)'}</span>
        </label>
        {error && <p className="admin-error">{error}</p>}
        <button className="btn-primary" disabled={busy || !name || !price || !image || ((Number(rewardDays) === 0) !== (Number(rewardDailyPoints) === 0))}>
          <PlusIcon width={18} height={18} /> {busy ? 'Ajout…' : limited ? 'Ajouter le produit limité' : 'Ajouter le produit'}
        </button>
      </form>

      <h3 className="admin-sub">{limited ? 'Produits limités' : 'Produits normaux'} en ligne ({shown.length})</h3>
      <div className="admin-list">
        {shown.map((p) => (
          <div className={`admin-item${p.available === false ? ' is-off' : ''}`} key={p.id}>
            <img src={p.image} alt="" />
            <span className="row-text">
              <strong>{p.name}</strong>
              <span className="muted small">{money(p.price)}{p.reward_days > 0 ? ` · ${p.reward_daily_points} FCFA/j pendant ${p.reward_days} j` : ' · Sans bonus quotidien'}</span>
            </span>
            <button
              type="button"
              className={`avail-btn${p.available === false ? '' : ' is-on'}`}
              aria-label={p.available === false ? 'Rendre disponible' : 'Rendre indisponible'}
              onClick={() => toggle(p)}
            >
              {p.available === false ? 'Indispo' : 'Dispo'}
            </button>
            <button type="button" className="icon-btn" aria-label="Supprimer" onClick={() => setConfirmDel(p)}>
              <TrashIcon width={18} height={18} />
            </button>
          </div>
        ))}
      </div>
      {confirmDel &&
        createPortal(
          <div className="confirm-backdrop" onClick={() => setConfirmDel(null)}>
            <div className="confirm-box" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
              <h3>Supprimer ce produit ?</h3>
              <p className="muted small">« {confirmDel.name} » sera supprimé définitivement.</p>
              <div className="confirm-actions">
                <button type="button" className="btn-ghost" onClick={() => setConfirmDel(null)}>
                  Annuler
                </button>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => {
                    const id = confirmDel.id
                    setConfirmDel(null)
                    remove(id)
                  }}
                >
                  Supprimer
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}

/* ---------- Onglet Utilisateurs ---------- */
function UsersTab({ code }) {
  const [users, setUsers] = useState(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState(null)
  const [onlineIds, setOnlineIds] = useState([]) // TIKKO-ONLINETOP-V1
  const known = useRef(new Set())

  useEffect(() => {
    adminUsers(code)
      .then((r) => setUsers(r.users))
      .catch((e) => setError(e.message))
  }, [code])

  // TIKKO-ONLINETOP-V1 : presence actualisee toutes les 5 secondes
  useEffect(() => {
    const load = () => adminOnline(code).then((r) => {
      const ids = (r.list || []).map((u) => u.id)
      setOnlineIds(ids)
      // membre connecte absent de la liste : on la recharge une seule fois pour lui
      const missing = ids.filter((id) => !known.current.has(id))
      if (missing.length && known.current.size) {
        missing.forEach((id) => known.current.add(id))
        adminUsers(code).then((x) => setUsers(x.users)).catch(() => {})
      }
    }).catch(() => {})
    load()
    const timer = setInterval(load, 5000)
    return () => clearInterval(timer)
  }, [code])

  if (error) return <p className="admin-error">{error}</p>
  if (!users) return <p className="muted small">Chargement…</p>

  const needle = q.trim().toLowerCase()
  users.forEach((u) => known.current.add(u.id))
  const live = new Set(onlineIds)
  const shown = (needle
    ? users.filter((u) => `${u.name} ${u.contact}`.toLowerCase().includes(needle))
    : [...users]
  ).sort((a, b) => live.has(b.id) - live.has(a.id) || b.id - a.id) // en ligne en haut, puis ordre habituel

  return (
    <>
      <input className="field" placeholder="Rechercher un nom ou un numéro" value={q} onChange={(e) => setQ(e.target.value)} />
      <h3 className="admin-sub">Inscrits ({shown.length})</h3>
      <div className="admin-list">
        {shown.map((u) => (
          <div className="admin-user admin-user-click" key={u.id} onClick={() => setOpenId(u.id)}>
            <div className="admin-user-top">
              <strong>{live.has(u.id) && <span className="online-dot" role="img" aria-label="En ligne" />}{u.name}{u.badge && <VipBadge />}</strong>
              <span className="muted small">{dateFr.format(new Date(u.created_at))}</span>
            </div>
            <a className="admin-user-phone" href={`tel:${u.contact}`} onClick={(e) => e.stopPropagation()}>
              {u.contact}
            </a>
            <div className="admin-user-meta muted small">
              <span>Total : {money(u.balance)}</span>
              <span>Retirable : {money(u.wd_balance)}</span>
              <span>Filleuls : {u.referrals}</span>
              {u.parent_name && <span>Parrain : {u.parent_name}</span>}
            </div>
          </div>
        ))}
      </div>
      {openId && <UserDetail code={code} id={openId} onClose={() => setOpenId(null)} onDeleted={(uid) => { setUsers((l) => (l || []).filter((u) => u.id !== uid)); setOpenId(null) }} />}
    </>
  )
}

/* ---------- Détail complet d'un utilisateur ---------- */
const ST = { pending: 'En attente', approved: 'Validé', rejected: 'Refusé' }
const DTABS = [
  ['resume', 'Résumé'],
  ['deposits', 'Dépôts'],
  ['withdrawals', 'Retraits'],
  ['orders', 'Produits'],
  ['earnings', 'Revenus'],
  ['team', 'Équipe'],
]

function UserDetail({ code, id, onClose, onDeleted }) {
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('resume')

  useEffect(() => {
    adminUserDetail(code, id)
      .then(setD)
      .catch((e) => setError(e.message))
  }, [code, id])

  const [newPwd, setNewPwd] = useState('')
  const [adj, setAdj] = useState(null)
  const [adjAmount, setAdjAmount] = useState('')
  const [wdAmount, setWdAmount] = useState('')
  const [tAmount, setTAmount] = useState('')
  const dropRecord = async (kind, rid) => {
    if (!window.confirm('Supprimer cette trace ? Le solde de l’utilisateur ne change pas.')) return
    try {
      await adminDeleteRecords(code, { kind, id: rid })
      setD({ ...d, [kind]: d[kind].filter((r) => r.id !== rid) })
    } catch (e) { setError(e.message) }
  }
  const dropAll = async (kind) => {
    if (!window.confirm('Effacer tout l’historique de cet onglet pour cet utilisateur ? (les éléments en attente sont conservés) Le solde ne change pas.')) return
    try {
      await adminDeleteRecords(code, { kind, userId: id, all: true })
      setD({ ...d, [kind]: d[kind].filter((r) => r.status === 'pending') })
    } catch (e) { setError(e.message) }
  }
  const row = (key, left, right, sub, kind) => (
    <div className="ud-row" key={key}>
      <div>
        <strong>{left}</strong>
        {sub && <div className="muted small">{sub}</div>}
      </div>
      <span className="small">{right}</span>
      {kind && <button type="button" className="btn-danger" onClick={() => dropRecord(kind, key)}>Suppr.</button>}
    </div>
  )
  const clearBtn = (kind) => (
    <button type="button" className="btn-danger" onClick={() => dropAll(kind)}>Tout effacer</button>
  )
  const empty = <p className="muted small">Aucun élément.</p>

  let body = <p className="muted small">Chargement…</p>
  if (error) body = <p className="admin-error">{error}</p>
  else if (d) {
    const t = d.totals
    if (tab === 'resume') {
      const ico = (p) => (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={p} /></svg>
      )
      const pill = (good, label) => <span className={`ud3-pill ${good ? 'ok' : 'ko'}`}>{ico(good ? 'M5 12.5l4.5 4.5L19 7.5' : 'M6 6l12 12M18 6L6 18')}{label}</span>
      const cards = [
        ['bal-v', 'Solde total (en vérification)', money(d.user.balance)],
        ['bal-w', 'Solde retirable', money(d.user.wd_balance)],
        ['dep-ok', 'Total déposé (validé)', money(t.dep_ok)],
        ['dep-pend', 'Dépôts en attente', money(t.dep_pending)],
        ['wd-ok', 'Total retiré (validé)', money(t.wd_ok)],
        ['wd-pend', 'Retraits en attente', money(t.wd_pending)],
        ['act', 'Produits achetés', `${t.orders_n} (${money(t.spent)})`],
        ['act', 'Revenus gagnés', money(t.earned)],
        ['act', 'Commissions parrainage', money(t.commissions)],
        ['act', 'Filleuls', t.referrals_n],
      ]
      const hold = (field) => ({
        onPointerDown: (e) => { const el = e.currentTarget; clearTimeout(el.__t); el.__t = setTimeout(() => setAdj(field), 700) },
        onPointerUp: (e) => clearTimeout(e.currentTarget.__t),
        onPointerLeave: (e) => clearTimeout(e.currentTarget.__t),
        onPointerCancel: (e) => clearTimeout(e.currentTarget.__t),
        onContextMenu: (e) => e.preventDefault(),
      })
      const adjust = async (sign) => {
        const a = Number(adjAmount)
        if (!a || a <= 0) return
        const label = adj === 'wd' ? 'solde retirable' : 'solde total'
        const reason = window.prompt('Motif (facultatif) :', 'Fraude')
        if (reason === null) return
        if (!window.confirm(`${sign < 0 ? 'Retirer' : 'Ajouter'} ${money(a)} ${sign < 0 ? 'du' : 'au'} ${label} de ${d.user.name} ?`)) return
        try {
          const r = await adminAdjustBalance(code, id, adj, sign * a, reason)
          setD({ ...d, user: { ...d.user, balance: r.balance, wd_balance: r.wd_balance } })
          setAdj(null)
          setAdjAmount('')
        } catch (err) { window.alert(err.message) }
      }
      const setBalance = async () => { // TIKKO-DEPSAFE-V1
        const target = Math.trunc(Number(adjAmount))
        if (adjAmount === '' || target < 0) return
        const current = Number(adj === 'wd' ? d.user.wd_balance : d.user.balance)
        if (target === current) return
        const label = adj === 'wd' ? 'solde retirable' : 'solde total'
        if (!window.confirm(`Remplacer le ${label} de ${d.user.name} : ${money(current)} devient ${money(target)} ?`)) return
        try {
          const r = await adminAdjustBalance(code, id, adj, target - current, 'Correction du solde')
          setD({ ...d, user: { ...d.user, balance: r.balance, wd_balance: r.wd_balance } })
          setAdj(null)
          setAdjAmount('')
        } catch (err) { window.alert(err.message) }
      }
      const launchWd = async () => {
        const a = Number(wdAmount)
        if (!a || a < 1) return
        if (!window.confirm(`Lancer un retrait de ${money(a)} pour ${d.user.name} ? Le montant sera retiré de son solde retirable.`)) return
        try {
          const r = await adminLaunchWithdrawal(code, id, a)
          setD({ ...d, user: { ...d.user, balance: r.balance, wd_balance: r.wd_balance }, withdrawals: [r.withdrawal, ...(d.withdrawals || [])], totals: { ...d.totals, wd_pending: Number(d.totals.wd_pending || 0) + a } })
          setWdAmount('')
        } catch (err) { window.alert(err.message) }
      }
      const move = async (backwards) => {
        const a = Number(tAmount)
        if (!a) return
        const q = backwards ? `Remettre ${money(a)} du solde retirable en vérification ?` : `Transférer ${money(a)} du solde total vers le solde retirable ?`
        if (!window.confirm(q)) return
        try {
          const r = await adminTransferBalance(code, id, a, backwards ? 'back' : undefined)
          setD({ ...d, user: { ...d.user, balance: r.balance, wd_balance: r.wd_balance } })
          setTAmount('')
        } catch (err) { window.alert(err.message) }
      }
      body = (
        <>
          <div className="ud3-grid">
            {cards.map(([c, k, v]) => (
              <div className={`ud3-card ${c}`} key={k} {...(c === 'bal-w' ? hold('wd') : c === 'bal-v' ? hold('total') : {})}>
                <span className="ud3-k">{k}</span>
                <strong className="ud3-v">{v}</strong>
              </div>
            ))}
            <PushStatusCard code={code} userId={id} />
          </div>
          <div className="ud3-two">
            <button type="button" className="btn-ghost ud3-btn" onClick={() => setAdj('total')}>Corriger solde total</button>
            <button type="button" className="btn-ghost ud3-btn" onClick={() => setAdj('wd')}>Corriger solde retirable</button>
          </div>
          {adj && (
            <div className="ud3-box">
              <span className="ud3-label">Rectifier le {adj === 'wd' ? 'solde retirable' : 'solde total'}</span>
              <input className="ud3-input" type="number" inputMode="numeric" min="0" placeholder="Montant" value={adjAmount} onChange={(e) => setAdjAmount(e.target.value)} />
              <div className="ud3-two">
                <button type="button" className="btn-danger ud3-btn" disabled={!Number(adjAmount)} onClick={() => adjust(-1)}>Retirer</button>
                <button type="button" className="btn-ghost ud3-btn" disabled={!Number(adjAmount)} onClick={() => adjust(1)}>Ajouter</button>
              </div>
              <button type="button" className="btn-primary ud3-btn" disabled={adjAmount === ''} onClick={setBalance}>Mettre ce montant comme nouveau solde</button>
              <button type="button" className="ud3-cancel" onClick={() => { setAdj(null); setAdjAmount('') }}>Annuler</button>
            </div>
          )}
          <div className="ud3-pills">
            {pill(d.canWithdraw.hasDeposit, 'Dépôt validé')}
            {pill(d.canWithdraw.hasProduct, 'Produit acheté')}
            {pill(d.wd?.hasPin, d.wd?.hasPin ? 'PIN défini' : 'PIN non défini')}
          </div>
          <p className="small ud3-line">
            Numéro de retrait : <strong>{d.wd?.phone || `${d.user.contact} (numéro du compte)`}</strong>
          </p>
          <details className="ud3-box">
            <summary className="ud3-label" style={{ display: 'list-item', cursor: 'pointer', margin: 0 }}>Transfert entre soldes</summary>
            <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
            <input className="ud3-input" type="number" inputMode="numeric" min="1" placeholder="Montant" value={tAmount} onChange={(e) => setTAmount(e.target.value)} />
            <div className="ud3-two">
              <button type="button" className="btn-primary ud3-btn" disabled={!Number(tAmount)} onClick={() => move(false)}>Vers retirable</button>
              <button type="button" className="btn-ghost ud3-btn" disabled={!Number(tAmount)} onClick={() => move(true)}>Vers vérification</button>
            </div>
            </div>
          </details>
          <details className="ud3-box">
            <summary className="ud3-label" style={{ display: 'list-item', cursor: 'pointer', margin: 0 }}>Lancer un retrait</summary>
            <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
            <input className="ud3-input" type="number" inputMode="numeric" min="1" placeholder="Montant" value={wdAmount} onChange={(e) => setWdAmount(e.target.value)} />
            <div className="ud3-two">
              <button type="button" className="btn-ghost ud3-btn" disabled={!d.user.wd_balance} onClick={() => setWdAmount(String(d.user.wd_balance))}>Tout le disponible</button>
              <button type="button" className="btn-primary ud3-btn" disabled={!Number(wdAmount)} onClick={launchWd}>Lancer</button>
            </div>
            </div>
          </details>
          <p className="muted small ud3-line">
            Inscrit le {dateFr.format(new Date(d.user.created_at))}
            {d.user.parent_name ? ` · Parrain : ${d.user.parent_name}` : ''}
            {d.user.ref_code ? ` · Code : ${d.user.ref_code}` : ''}
          </p>
          <details className="ud3-box">
            <summary className="ud3-label" style={{ display: 'list-item', cursor: 'pointer', margin: 0 }}>Mot de passe</summary>
            <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
            <div className="ud3-pwd">
              <input className="ud3-input" type="text" autoComplete="off" placeholder="Nouveau mot de passe (8 min.)" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} />
              <button type="button" className="btn-primary ud3-btn" disabled={newPwd.length < 8} onClick={async () => {
                if (!window.confirm(`Changer le mot de passe de ${d.user.name} ? Sa session sera aussi déconnectée.`)) return
                try { await adminSetPassword(code, id, newPwd); setNewPwd(''); window.alert('Mot de passe changé. Donne-le au client.') } catch (err) { window.alert(err.message) }
              }}>Changer</button>
            </div>
            </div>
          </details>
          <details className="ud3-box">
            <summary className="ud3-label" style={{ display: 'list-item', cursor: 'pointer', margin: 0 }}>Notification push</summary>
            <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
              <UserPush code={code} contact={d.user.contact} />
            </div>
          </details>
          <details className="ud3-box">
            <summary className="ud3-label" style={{ display: 'list-item', cursor: 'pointer', margin: 0 }}>Autres actions</summary>
            <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
          <div className="ud3-two">
            <button type="button" className={`${d.user.badge ? 'btn-ghost' : 'btn-primary'} ud3-btn`} onClick={async () => {
              try {
                const r = await adminSetBadge(code, id, !d.user.badge)
                setD({ ...d, user: { ...d.user, badge: r.badge } })
              } catch (err) { window.alert(err.message) }
            }}>{d.user.badge ? 'Retirer le badge' : 'Badge prioritaire'}</button>
            <button type="button" className="btn-ghost ud3-btn" onClick={async () => {
              if (!window.confirm(`Déconnecter la session de ${d.user.name} ?`)) return
              try { await adminLogoutUser(code, id); window.alert('Session déconnectée.') } catch (err) { window.alert(err.message) }
            }}>Déconnecter la session</button>
            {d.wd?.hasPin && (
              <button type="button" className="btn-ghost ud3-btn" onClick={async () => {
                if (!window.confirm('Réinitialiser le code PIN de retrait de cet utilisateur ?')) return
                try { await adminResetWdPin(code, id); setD({ ...d, wd: { ...d.wd, hasPin: false } }) } catch (e) { setError(e.message) }
              }}>Réinitialiser le PIN</button>
            )}
          </div>
          <button type="button" className="btn-danger ud3-btn ud3-full" onClick={async () => {
            if (!window.confirm(`Supprimer définitivement le compte de ${d.user.name} (${d.user.contact}) ?\nSolde, produits, dépôts, retraits et historique seront effacés. Cette action est irréversible.`)) return
            try { await adminDeleteUser(code, id); onDeleted?.(id) } catch (e) { setError(e.message) }
          }}>Supprimer ce compte</button>
            </div>
          </details>
        </>
      )
    }
    if (tab === 'deposits')
      body = d.deposits.length ? <>{clearBtn('deposits')}{d.deposits.map((x) => row(x.id, money(x.amount), ST[x.status] || x.status, `${x.method} · frais ${money(x.fee)} · ${dateFr.format(new Date(x.created_at))}`, 'deposits'))}</> : empty
    if (tab === 'withdrawals')
      body = d.withdrawals.length ? <>{clearBtn('withdrawals')}{d.withdrawals.map((x) => row(x.id, money(x.net ?? x.amount), ST[x.status] || x.status, `demandé ${money(x.amount)} · frais ${money(x.fee)} · ${x.phone} · ${dateFr.format(new Date(x.created_at))}`, 'withdrawals'))}</> : empty
    if (tab === 'orders')
      body = d.orders.length ? d.orders.map((x) => (
        <div className="ud-row" key={x.id}>
          <div>
            <strong>{x.name}</strong>
            <div className="muted small">{`Payé ${x.paid_days}/${x.reward_days} j · ${money(x.reward_daily_points)}/jour · ${dateFr.format(new Date(x.created_at))}`}</div>
          </div>
          <span className="small">{money(x.price)}</span>
          <button type="button" className="btn-danger" onClick={async () => {
            if (!window.confirm(`Retirer le produit ${x.name} de ${d.user.name} ?\nIl ne génèrera plus de gains. Aucun remboursement n’est fait.`)) return
            try { await adminDeleteOrder(code, x.id); setD({ ...d, orders: d.orders.filter((o) => o.id !== x.id) }) } catch (e) { setError(e.message) }
          }}>Retirer</button>
        </div>
      )) : empty
    if (tab === 'earnings')
      body = d.earnings.length ? <>{clearBtn('earnings')}{d.earnings.map((x) => row(x.id, `+${money(x.amount)}`, x.balance_type, `${x.description} · ${dateFr.format(new Date(x.created_at))}`, 'earnings'))}</> : empty
    if (tab === 'team')
      body = d.referrals.length ? d.referrals.map((x) => row(x.id, x.name, x.contact, dateFr.format(new Date(x.created_at)))) : empty
  }

  return createPortal(
    <div className="sheet-backdrop ud-backdrop" onClick={onClose}>
      <div className="sheet glass ud-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="admin-user-top">
          <h2 className="section-title">{d ? d.user.name : 'Utilisateur'}{d?.user?.badge && <VipBadge />}</h2>
          <button type="button" className="ud-close" onClick={onClose} aria-label="Fermer">✕</button>
        </div>
        {d && <a className="admin-user-phone" href={`tel:${d.user.contact}`}>{d.user.contact}</a>}
        <div className="ud-tabs">
          {DTABS.map(([k, label]) => (
            <button type="button" key={k} className={`ud-tab${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}>
              {label}
            </button>
          ))}
        </div>
        {body}
      </div>
    </div>,
    document.body
  )
}

/* ---------- Onglet Notifications ---------- */
const NOTIF_COLORS = [
  { id: '', label: 'Par défaut' },
  { id: 'green', label: 'Vert' },
  { id: 'red', label: 'Rouge' },
  { id: 'blue', label: 'Bleu' },
  { id: 'orange', label: 'Orange' },
  { id: 'purple', label: 'Violet' },
  { id: 'yellow', label: 'Jaune' },
]

function NotifsTab({ code, embedded }) {
  const [list, setList] = useState(null)
  const [when, setWhen] = useState('now')
  const [delayValue, setDelayValue] = useState('')
  const [delayUnit, setDelayUnit] = useState('min')
  const [sched, setSched] = useState([])
  const [target, setTarget] = useState('all')
  const [color, setColor] = useState('')
  const [image, setImage] = useState('')
  const [picked, setPicked] = useState([])
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [busy, setBusy] = useState(false)

  const reload = () =>
    adminNotifications(code)
      .then((r) => { setList(r.notifications || []); setSched(r.scheduled || []) })
      .catch((e) => setError(e.message))

  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code])

  const send = async (e) => {
    e.preventDefault()
    setError('')
    setOk('')
    setBusy(true)
    try {
      await adminSendNotification(code, { title, body: text, phone: target === 'one' ? 'selection' : '', phones: target === 'one' ? picked.map((u) => u.contact) : [], image, color, ...(when === 'later' ? { delay_minutes: Math.max(1, Math.round(Number(delayValue) * (delayUnit === 'h' ? 60 : 1))) } : {}) })
      setTitle('')
      setText('')
      setImage('')
      setColor('')
      setPicked([])
      setOk(when === 'later' ? 'Notification programmée.' : target === 'one' ? `Notification envoyée à ${picked.length} personne(s).` : 'Notification envoyée à tout le monde.')
      setWhen('now')
      setDelayValue('')
      await reload()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async (id) => {
    try {
      await adminDeleteNotification(code, id)
      await reload()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <>
      <form className="admin-form" onSubmit={send}>
        <div className="ud-tabs">
          <button type="button" className={`ud-tab${target === 'all' ? ' on' : ''}`} onClick={() => setTarget('all')}>Tout le monde</button>
          <button type="button" className={`ud-tab${target === 'one' ? ' on' : ''}`} onClick={() => setTarget('one')}>Certaines personnes</button>
        </div>
        {target === 'one' && (
          <UserPicker code={code} picked={picked} onChange={setPicked} />
        )}
        <input className="field" maxLength={80} placeholder="Titre" value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea className="field" rows={4} maxLength={500} placeholder="Message" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="notif-colors" role="radiogroup" aria-label="Couleur de la notification">
          {NOTIF_COLORS.map((c) => (
            <button type="button" key={c.id || 'none'} className={`notif-color nc-${c.id || 'none'}${color === c.id ? ' on' : ''}`} aria-label={c.label} title={c.label} onClick={() => setColor(c.id)} />
          ))}
        </div>
        <label className="btn-ghost notif-pick">
          {image ? 'Changer l’image' : 'Ajouter une image (facultatif)'}
          <input type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try { setImage(await compressImage(f, 900)) } catch (err) { setError(err.message) }
          }} />
        </label>
        {image && (
          <div className="notif-preview">
            <img src={image} alt="" />
            <button type="button" className="btn-danger" onClick={() => setImage('')}>Retirer l’image</button>
          </div>
        )}
        {error && <p className="admin-error">{error}</p>}
        <div className="ud-tabs">
          <button type="button" className={`ud-tab${when === 'now' ? ' on' : ''}`} onClick={() => setWhen('now')}>Envoyer maintenant</button>
          <button type="button" className={`ud-tab${when === 'later' ? ' on' : ''}`} onClick={() => setWhen('later')}>Programmer</button>
        </div>
        {when === 'later' && (
          <div className="notif-delay">
            <span className="muted small">Envoyer dans</span>
            <input className="field" type="number" inputMode="numeric" min="1" placeholder="Durée" value={delayValue} onChange={(e) => setDelayValue(e.target.value)} />
            <select className="field" value={delayUnit} onChange={(e) => setDelayUnit(e.target.value)}>
              <option value="min">minutes</option>
              <option value="h">heures</option>
            </select>
            {Number(delayValue) > 0 && <span className="muted small">Envoi prévu : {dateFr.format(new Date(Date.now() + Number(delayValue) * (delayUnit === 'h' ? 3600000 : 60000)))}</span>}
          </div>
        )}
        {ok && <p className="small">{ok}</p>}
        <button className="btn-primary" disabled={busy || !title.trim() || !text.trim() || (target === 'one' && !picked.length) || (when === 'later' && !(Number(delayValue) > 0))}>
          {busy ? 'Envoi…' : when === 'later' ? 'Programmer la notification' : 'Envoyer la notification'}
        </button>
      </form>

      {sched.length > 0 && (
        <>
          <h3 className="admin-sub">Programmées ({sched.length})</h3>
          <div className="admin-list">
            {sched.map((n) => (
              <div className="admin-item" key={n.id}>
                <span className="row-text">
                  <strong>{n.title}</strong>
                  <span className="muted small">{n.body}</span>
                  <span className="muted small">
                    {n.user_id ? `À : ${n.user_name} (${n.user_contact})` : 'À : tout le monde'} · envoi le {dateFr.format(new Date(n.send_at))}{n.has_image ? ' · avec image' : ''}
                  </span>
                </span>
                <button type="button" className="icon-btn" aria-label="Annuler l’envoi" onClick={async () => {
                  try { await adminDeleteScheduledNotification(code, n.id); await reload() } catch (err) { setError(err.message) }
                }}>
                  <TrashIcon width={18} height={18} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {!embedded && (
        <>
      <h3 className="admin-sub">Envoyées ({list ? list.length : '…'})</h3>
      <div className="admin-list">
        {list && list.length === 0 && <p className="muted small">Aucune notification envoyée.</p>}
        {(list || []).map((n) => (
          <div className="admin-item" key={n.id}>
            <span className="row-text">
              <strong>{n.title}</strong>
              {n.image_url && <img className="notif-thumb" src={notifImageUrl(n.image_url)} alt="" loading="lazy" />}
              <span className="muted small">{n.body}</span>
              <span className="muted small">
                {n.user_id ? `À : ${n.user_name} (${n.user_contact})` : 'À : tout le monde'} · {dateFr.format(new Date(n.created_at))}
              </span>
            </span>
            <button type="button" className="icon-btn" aria-label="Supprimer" onClick={() => remove(n.id)}>
              <TrashIcon width={18} height={18} />
            </button>
          </div>
        ))}
      </div>
        </>
      )}
    </>
  )
}

/* ---------- Onglet Dépôts : validation manuelle ---------- */
const DEP_FILTERS = [
  { id: 'pending', label: 'En attente' },
  { id: 'approved', label: 'Validés' },
  { id: 'rejected', label: 'Refusés' },
]

function DepositsTab({ code }) {
  const [status, setStatus] = useState('pending')
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [zoom, setZoom] = useState('')
  const [amounts, setAmounts] = useState({})
  const [busyId, setBusyId] = useState(null)
  // TIKKO-DEPSAFE-V1 : doublons + sticker de validation
  const [done, setDone] = useState([])
  const [sticker, setSticker] = useState(null)

  useEffect(() => {
    adminDeposits(code, 'approved').then((r) => setDone(r.deposits)).catch(() => {})
  }, [code])

  useEffect(() => {
    if (!sticker) return
    const t = setTimeout(() => setSticker(null), 2800)
    return () => clearTimeout(t)
  }, [sticker])

  const duplicate = (d) => {
    const near = (x) => Math.abs(new Date(x.created_at) - new Date(d.created_at)) < 48 * 3600 * 1000
    const same = (x) => x.id !== d.id && (x.proof === d.proof || (x.contact === d.contact && Number(x.total) === Number(d.total) && near(x)))
    if (done.some(same)) return 'Attention : une demande identique a DÉJÀ ÉTÉ VALIDÉE.'
    if (list?.some((x) => x.status === 'pending' && same(x))) return 'Attention : une autre demande identique est en attente.'
    return ''
  }

  useEffect(() => {
    setList(null)
    adminDeposits(code, status)
      .then((r) => setList(r.deposits))
      .catch((e) => setError(e.message))
  }, [code, status])

  const decide = async (id, action) => {
    const d = list.find((x) => x.id === id)
    const amount = Number(amounts[id]) || Number(d.amount)
    if (action === 'approve') {
      const warn = duplicate(d)
      if (!window.confirm(`${warn ? warn + '\n\n' : ''}Valider ${money(amount)} pour ${d.name} (${d.contact}) ?`)) return
    }
    setBusyId(id)
    setError('')
    try {
      await adminDecideDeposit(code, id, action, action === 'approve' ? Number(amounts[id]) || undefined : undefined)
      setList((l) => l.filter((d) => d.id !== id))
      if (action === 'approve') {
        setDone((l) => [{ ...d, status: 'approved' }, ...l])
        setSticker({ amount, name: d.name })
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      {sticker && createPortal(
        <div className="tk-stamp" role="status" onClick={() => setSticker(null)}>
          <div className="tk-stamp-card">
            <svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24" /><path d="M14 27l8 8 16-17" /></svg>
            <strong>DÉPÔT VALIDÉ</strong>
            <b>{money(sticker.amount)}</b>
            <span>{sticker.name}</span>
          </div>
        </div>,
        document.body,
      )}
      <div className="admin-filters">
        {DEP_FILTERS.map((f) => (
          <button
            type="button"
            key={f.id}
            className={`admin-tab${status === f.id ? ' is-active' : ''}`}
            onClick={() => setStatus(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>
      {error && <p className="admin-error">{error}</p>}
      {!list && <p className="muted small">Chargement…</p>}
      {list && list.length === 0 && <p className="muted small">Aucun dépôt ici.</p>}
      <div className="admin-list">
        {list?.map((d) => (
          <div className="admin-deposit" key={d.id}>
            <button type="button" className="admin-proof" onClick={() => setZoom(d.proof)} aria-label="Voir la capture">
              <img src={d.proof} alt="" />
            </button>
            <div className="admin-deposit-info">
              <strong>{money(d.amount)}</strong>
              <span className="muted small">
                {d.method === 'btc' ? 'Bitcoin' : 'Wave'} · envoyé {money(d.total)}
              </span>
              <span className="small">{d.name}{d.badge && <VipBadge />}</span>
              <a className="admin-user-phone small" href={`tel:${d.contact}`}>
                {d.contact}
              </a>
              <span className="muted small">{dateFr.format(new Date(d.created_at))}</span>
            </div>
            {d.status === 'pending' && duplicate(d) && <p className="dep-dup">⚠️ {duplicate(d)}</p>}
            {d.status === 'pending' && (
              <label className="admin-deposit-edit small muted">
                Montant à créditer (modifiable)
                <input type="number" inputMode="numeric" min="1" value={amounts[d.id] ?? d.amount} onChange={(e) => setAmounts((a) => ({ ...a, [d.id]: e.target.value }))} />
              </label>
            )}
            {d.status === 'pending' && (
              <div className="admin-deposit-actions">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={busyId === d.id}
                  onClick={() => decide(d.id, 'approve')}
                >
                  <CheckIcon width={18} height={18} /> Valider
                </button>
                <button
                  type="button"
                  className="btn-primary btn-ghost"
                  disabled={busyId === d.id}
                  onClick={() => decide(d.id, 'reject')}
                >
                  <CloseIcon width={18} height={18} /> Refuser
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
      {zoom && (
        <div className="admin-zoom" onClick={() => setZoom('')}>
          <img src={zoom} alt="Capture du dépôt" />
        </div>
      )}
    </>
  )
}

/* ---------- Onglet Retraits : envoyer par Wave puis valider ---------- */
function WithdrawalsTab({ code }) {
  const [status, setStatus] = useState('pending')
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  useEffect(() => {
    setList(null)
    adminWithdrawals(code, status)
      .then((r) => setList(r.withdrawals))
      .catch((e) => setError(e.message))
  }, [code, status])

  const decide = async (id, action) => {
    setBusyId(id)
    setError('')
    try {
      await adminDecideWithdrawal(code, id, action)
      setList((l) => l.filter((w) => w.id !== id))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <div className="admin-filters">
        {DEP_FILTERS.map((f) => (
          <button
            type="button"
            key={f.id}
            className={`admin-tab${status === f.id ? ' is-active' : ''}`}
            onClick={() => setStatus(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>
      {error && <p className="admin-error">{error}</p>}
      {!list && <p className="muted small">Chargement…</p>}
      {list && list.length === 0 && <p className="muted small">Aucun retrait ici.</p>}
      <div className="admin-list">
        {list?.map((w) => (
          <div className="admin-user" key={w.id}>
            <div className="admin-user-top">
              <strong>{money(w.net ?? w.amount)}</strong>
              <span className="muted small">{dateFr.format(new Date(w.created_at))}</span>
            </div>
            <span className="muted small">À envoyer · demandé {money(w.amount)} · frais {money(w.fee)}</span>
            <span className="small">{w.name}{w.badge && <VipBadge />}</span>
            <a className="admin-user-phone" href={`tel:${w.phone}`}>
              Wave · {w.phone}
            </a>
            {w.status === 'pending' && (
              <div className="admin-deposit-actions">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={busyId === w.id}
                  onClick={() => decide(w.id, 'approve')}
                >
                  <CheckIcon width={18} height={18} /> Valider
                </button>
                <button
                  type="button"
                  className="btn-primary btn-ghost"
                  disabled={busyId === w.id}
                  onClick={() => decide(w.id, 'reject')}
                >
                  <CloseIcon width={18} height={18} /> Refuser
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  )
}

/* ---------- Onglet Paiement : numéro Wave + adresse Bitcoin ---------- */
function SettingsTab({ code }) {
  const [wave, setWave] = useState('')
  const [btc, setBtc] = useState('')
  const [referralRate, setReferralRate] = useState('30')
  const [referralRate2, setReferralRate2] = useState('0')
  const [referralRate3, setReferralRate3] = useState('0')
  const [withdrawalMin, setWithdrawalMin] = useState('1500')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    adminSettings(code)
      .then(({ settings }) => {
        setWave(settings.wave_number)
        setBtc(settings.btc_address)
        setReferralRate(String(settings.referral_rate ?? '30'))
        setReferralRate2(String(settings.referral_rate_2 ?? '0'))
        setReferralRate3(String(settings.referral_rate_3 ?? '0'))
        setWithdrawalMin(String(settings.withdrawal_min ?? '1500'))
      })
      .catch((e) => setError(e.message))
  }, [code])

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setMsg('')
    setError('')
    try {
      await adminSettings(code, { wave_number: wave, btc_address: btc, referral_rate: referralRate, referral_rate_2: referralRate2, referral_rate_3: referralRate3, withdrawal_min: withdrawalMin })
      setMsg('Paramètres enregistrés.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="admin-form" onSubmit={save}>
      <label className="admin-label">
        <span className="muted small">Lien de paiement Wave (vide = lien par defaut)</span>
        <input className="field" inputMode="url" placeholder="https://pay.wave.com/m/..." value={wave} onChange={(e) => setWave(e.target.value)} />
      </label>
      <label className="admin-label">
        <span className="muted small">Adresse Bitcoin</span>
        <input className="field" value={btc} onChange={(e) => setBtc(e.target.value)} />
      </label>
      <label className="admin-label">
        <span className="muted small">Commission sur le premier dépôt du filleul (%)</span>
        <input className="field" type="number" min="0" max="100" step="0.01" inputMode="decimal" value={referralRate} onChange={(e) => setReferralRate(e.target.value)} />
      </label>
      <label className="admin-label">
        <span className="muted small">Niveau 2 : filleuls de tes filleuls (%)</span>
        <input className="field" type="number" min="0" max="100" step="0.01" inputMode="decimal" value={referralRate2} onChange={(e) => setReferralRate2(e.target.value)} />
      </label>
      <label className="admin-label">
        <span className="muted small">Niveau 3 : filleuls du niveau 2 (%)</span>
        <input className="field" type="number" min="0" max="100" step="0.01" inputMode="decimal" value={referralRate3} onChange={(e) => setReferralRate3(e.target.value)} />
        <span className="muted small">Taux modifiable de 0 à 100 %. Il s'applique aux prochains premiers dépôts validés.</span>
      </label>
      <label className="admin-label">
        <span className="muted small">Montant minimum d'un retrait (FCFA)</span>
        <input className="field" type="number" min="1" max="10000000" step="1" inputMode="numeric" value={withdrawalMin} onChange={(e) => setWithdrawalMin(e.target.value)} />
        <span className="muted small">Un utilisateur pourra retirer ce montant ou davantage. Valeur initiale : 1 500 FCFA.</span>
      </label>
      {error && <p className="admin-error">{error}</p>}
      {msg && <p className="muted small">{msg}</p>}
      <button className="btn-primary" disabled={busy}>
        {busy ? 'Enregistrement…' : 'Enregistrer'}
      </button>
      <div className="ud2-box">
        <strong>Soldes</strong>
        <span className="muted small">Déplace le solde total de tous les comptes vers leur solde retirable (dépôts non dépensés compris).</span>
        <button type="button" className="btn-ghost" disabled={busy} onClick={async () => {
          if (!window.confirm('Déplacer le solde total de TOUS les comptes vers le solde retirable ?')) return
          setBusy(true); setMsg(''); setError('')
          try {
            const r = await adminSweepBalances(code)
            setMsg(`${r.accounts} compte(s) transféré(s), ${fmt.format(r.total)} au total.`)
          } catch (err) { setError(err.message) } finally { setBusy(false) }
        }}>Tout transférer vers le solde retirable</button>
      </div>
    </form>
  )
}

// ---------- Cadeaux (codes) : TIKKO-GIFTS-V1 ----------
function randomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}

function GiftsTab({ code }) {
  const [gifts, setGifts] = useState(null)
  const [giftCode, setGiftCode] = useState('')
  const [amount, setAmount] = useState('')
  const [maxUses, setMaxUses] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    adminGifts(code)
      .then((r) => setGifts(r.gifts || []))
      .catch((e) => setError(e.message))
  }, [code])

  const run = async (fn) => {
    setError('')
    try {
      const r = await fn()
      setGifts(r.gifts || [])
      return true
    } catch (e) {
      setError(e.message)
      return false
    }
  }

  const add = async (e) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    const ok = await run(() => adminSaveGift(code, { code: giftCode, amount: Number(amount), maxUses: Number(maxUses) }))
    if (ok) {
      setGiftCode('')
      setAmount('')
      setMaxUses('')
    }
    setBusy(false)
  }

  return (
    <>
      <form className="admin-form" onSubmit={add}>
        <label className="admin-label">
          <span className="muted small">Code du cadeau (lettres, chiffres — vide = généré automatiquement)</span>
          <div className="gift-code-row">
            <input
              className="field"
              placeholder="Ex. : TIKKO2026"
              autoCapitalize="characters"
              value={giftCode}
              onChange={(e) => setGiftCode(e.target.value.replace(/[^A-Za-z0-9_-]/g, '').toUpperCase())}
            />
            <button type="button" className="icon-btn" aria-label="Générer un code" onClick={() => setGiftCode(randomCode())}>
              <GiftIcon width={18} height={18} />
            </button>
          </div>
        </label>
        <label className="admin-label">
          <span className="muted small">Montant du cadeau (ajouté au solde réel)</span>
          <input className="field" inputMode="numeric" placeholder="Ex. : 500" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} />
        </label>
        <label className="admin-label">
          <span className="muted small">Nombre de personnes (les premières seulement)</span>
          <input className="field" inputMode="numeric" placeholder="Ex. : 50" value={maxUses} onChange={(e) => setMaxUses(e.target.value.replace(/\D/g, ''))} />
        </label>
        {error && <p className="admin-error">{error}</p>}
        <button className="btn-primary" disabled={busy || !Number(amount) || !Number(maxUses)}>
          <PlusIcon width={18} height={18} /> {busy ? 'Création…' : 'Créer le cadeau'}
        </button>
      </form>

      <h3 className="admin-sub">Cadeaux ({gifts ? gifts.length : '…'})</h3>
      <div className="admin-list">
        {gifts && gifts.length === 0 && <p className="muted small">Aucun cadeau pour le moment.</p>}
        {(gifts || []).map((g) => {
          const full = g.used_count >= g.max_uses
          const state = g.expired ? { t: 'Expiré', c: 'is-ko' } : !g.active ? { t: 'Désactivé', c: 'is-ko' } : full ? { t: 'Épuisé', c: 'is-pending' } : { t: 'Actif', c: 'is-ok' }
          return (
            <div className="admin-item" key={g.id}>
              <span className="row-text">
                <strong className="gift-code">{g.code}</strong>
                <span className="muted small">
                  {money(g.amount)} · {g.used_count}/{g.max_uses} personnes · {g.expired ? 'expiré à minuit' : 'expire ce soir à minuit'}
                </span>
              </span>
              <span className={`pay-badge ${state.c}`}>{state.t}</span>
              <button type="button" className="icon-btn" aria-label="Activer ou désactiver" onClick={() => run(() => adminToggleGift(code, g.id))}>
                <CheckIcon width={18} height={18} />
              </button>
              <button type="button" className="icon-btn" aria-label="Supprimer" onClick={() => run(() => adminDeleteGift(code, g.id))}>
                <TrashIcon width={18} height={18} />
              </button>
            </div>
          )
        })}
      </div>

      <GiftSender code={code} compress={compressImage} onGifts={setGifts} />
    </>
  )
}

// ---------- Lien Telegram des cadeaux : TIKKO-GIFTS-TG-V1 ----------
function GiftTelegram({ code }) {
  const [link, setLink] = useState('')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    adminGiftTelegram(code)
      .then((r) => setLink(r.telegram || ''))
      .catch((e) => setError(e.message))
  }, [code])

  const save = async (e) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setMsg('')
    setError('')
    try {
      const r = await adminGiftTelegram(code, link)
      setLink(r.telegram || '')
      setMsg('Lien enregistré.')
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  return (
    <>
      <h3 className="admin-sub">Groupe Telegram des cadeaux</h3>
      <form className="admin-form" onSubmit={save}>
        <label className="admin-label">
          <span className="muted small">Lien du groupe (affiché sur le bouton Telegram de la section Cadeaux)</span>
          <input className="field" placeholder="https://t.me/nom_du_groupe" autoCapitalize="none" value={link} onChange={(e) => setLink(e.target.value)} />
        </label>
        {error && <p className="admin-error">{error}</p>}
        {msg && <p className="form-msg is-ok">{msg}</p>}
        <button className="btn-primary" disabled={busy}>
          <TelegramIcon width={18} height={18} /> {busy ? 'Enregistrement…' : 'Enregistrer le lien'}
        </button>
      </form>
    </>
  )
}

export default function AdminPanel({ code, products, onChange, onClose, initialTab = 'stats' }) {
  const [tab, setTab] = useState(initialTab)
  const swipe = useRef(null)
  const subs = TABS.find((t) => t.subs?.some(([k]) => k === tab))?.subs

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
          {TABS.map(({ id, label, Icon, subs }) => (
            <button
              type="button"
              key={id}
              className={`admin-tab${(subs ? subs.some(([k]) => k === tab) : tab === id) ? ' is-active' : ''}`}
              onClick={() => { if (!subs) setTab(id); else if (!subs.some(([k]) => k === tab)) setTab(subs[0][0]) }}
            >
              <Icon width={18} height={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </header>

      <div
        className="admin-body"
        onTouchStart={(e) => {
          const skip = !subs || e.target.closest('input, textarea, select')
          swipe.current = skip ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY }
        }}
        onTouchEnd={(e) => {
          if (!swipe.current || !subs) return
          const dx = e.changedTouches[0].clientX - swipe.current.x
          const dy = e.changedTouches[0].clientY - swipe.current.y
          if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) setTab(subs[dx < 0 ? 1 : 0][0])
        }}
      >
        {subs && (
          <div className="ud-tabs" style={{ marginBottom: 12 }}>
            {subs.map(([k, label]) => (
              <button type="button" key={k} style={{ flex: 1 }} className={`ud-tab${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}>{label}</button>
            ))}
          </div>
        )}
        <AdminPushSwitch />
        {tab === 'stats' && <StatsTab code={code} />}
        {tab === 'products' && <ProductsTab code={code} products={products} onChange={onChange} />}
        {tab === 'users' && <Cleanup code={code}><UsersTab code={code} /></Cleanup>}
        {tab === 'deposits' && <DepositsTab code={code} />}
        {tab === 'withdrawals' && <WithdrawalsTab code={code} />}
        {tab === 'gifts' && (<><GiftsTab code={code} /><GiftTelegram code={code} /></>)}
        {tab === 'notifs' && <NotifsTab code={code} />}
        {tab === 'push' && <PushTab code={code} />}
        {tab === 'support' && <AdminSupport code={code} />}
        {tab === 'settings' && <SettingsTab code={code} />}
      </div>
    </div>,
    document.body,
  )
}
