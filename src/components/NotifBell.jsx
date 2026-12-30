import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { BellIcon } from './icons'
import TopBar from './TopBar'
import './NotifBell.css' // TIKKO-NOTIF-V4
import { fetchNotifications, markNotificationsRead, reactToNotification, getToken, notifImageUrl } from '../api'

const dateFr = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

// 5 reactions (TIKKO-REACT-V1)
const REACTIONS = [
  { key: 'heart', emoji: '\u2764\uFE0F' },
  { key: 'like', emoji: '\uD83D\uDC4D' },
  { key: 'laugh', emoji: '\uD83D\uDE02' },
  { key: 'wow', emoji: '\uD83D\uDE2E' },
  { key: 'fire', emoji: '\uD83D\uDD25' },
]

// Cloche de notifications : point rouge animé seulement s'il y a du non lu
const nf = new Intl.NumberFormat('fr-FR')
const money = (v) => `${nf.format(v || 0)} FCFA`

// Carte structurée d'une notification de dépôt / retrait (TIKKO-TXNOTIF-V1)
function TxCard({ n, onOpen }) {
  const m = n.meta || {}
  const ok = m.status === 'approved'
  const isWd = n.kind === 'withdrawal'
  const rows = [[isWd ? 'Montant demandé' : 'Montant', money(m.amount)]]
  if (isWd) {
    rows.push(['Frais', money(m.fee)])
    if (ok) rows.push(['Montant envoyé', money(m.net)])
    if (m.phone) rows.push(['Numéro', m.phone])
  } else {
    if (m.method) rows.push(['Moyen', String(m.method).charAt(0).toUpperCase() + String(m.method).slice(1)])
    if (m.fee) rows.push(['Frais', money(m.fee)])
  }
  if (m.ref) rows.push(['Référence', `#${m.ref}`])
  rows.push(['Statut', ok ? 'Validé' : 'Refusé'])
  return (
    <details className={`nf-tx ${ok ? 'ok' : 'ko'}`}>
      <summary>
        <i>{ok ? '✓' : '✕'}</i>
        <span><strong>{n.title}</strong><small>{dateFr.format(new Date(n.created_at))}</small></span>
        <b>{money(m.amount)}</b>
      </summary>
      <p>{n.body}</p>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <button type="button" onClick={() => onOpen(n.action)}>{isWd ? 'Voir mes retraits' : 'Voir mes recharges'}</button>
    </details>
  )
}

export default function NotifBell({ onAction, strip }) {
  const [tab, setTab] = useState('all')

  const [list, setList] = useState([])
  const [unread, setUnread] = useState(0)
  const [open, setOpen] = useState(false)
  const [multi, setMulti] = useState(false) // TIKKO-MULTIREACT-V1

  const load = useCallback(() => {
    const token = getToken()
    if (!token) return
    fetchNotifications(token)
      .then((r) => {
        setList(r.notifications || [])
        setUnread(r.unread || 0)
        setMulti(Boolean(r.multi))
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    load()
    const timer = setInterval(load, 60000)
    return () => clearInterval(timer)
  }, [load])

  const react = (n, key) => {
    const token = getToken()
    if (!token) return
    if (multi) {
      setList((l) => l.map((x) => (x.id === n.id ? { ...x, reactions: { ...(x.reactions || {}), [key]: ((x.reactions || {})[key] || 0) + 1 } } : x)))
      reactToNotification(token, n.id, key).catch(() => load())
      return
    }
    const prev = list
    setList((l) =>
      l.map((x) => {
        if (x.id !== n.id) return x
        const reactions = { ...(x.reactions || {}) }
        if (x.myReaction) reactions[x.myReaction] = Math.max(0, (reactions[x.myReaction] || 1) - 1)
        const myReaction = x.myReaction === key ? null : key
        if (myReaction) reactions[key] = (reactions[key] || 0) + 1
        return { ...x, reactions, myReaction }
      }),
    )
    reactToNotification(token, n.id, key)
      .then((r) =>
        setList((l) => l.map((x) => (x.id === n.id ? { ...x, reactions: r.reactions, myReaction: r.myReaction } : x))),
      )
      .catch(() => setList(prev))
  }

  const openSheet = () => {
    setOpen(true)
    load()
    const token = getToken()
    if (token && unread > 0) {
      markNotificationsRead(token)
        .then(() => setUnread(0))
        .catch(() => {})
    }
  }

  const shown = list.filter((n) => tab === 'all' || (tab === 'tx') === Boolean(n.kind))

  return (
    <>
      {strip ? (
        <button type="button" className={`nf-strip${unread > 0 ? ' has-new' : ''}`} onClick={openSheet}>
          <i><BellIcon width={20} height={20} /></i>
          <span>
            <strong>{unread > 0 ? `${unread} nouveauté${unread > 1 ? 's' : ''}` : 'Notifications'}</strong>
            <small>{list[0]?.title || 'Rien de neuf pour le moment'}</small>
          </span>
          <b>→</b>
        </button>
      ) : (
        <button type="button" className="icon-btn" aria-label="Notifications" onClick={openSheet}>
          <BellIcon width={22} height={22} />
          {unread > 0 && <span className="dot notif-dot" />}
        </button>
      )}
      {open &&
        createPortal(
          <div className="nf">
            <TopBar title="Notifications" onBack={() => setOpen(false)} />
            <div className="nf-tabs">
              {[['all', 'Tout'], ['tx', 'Mon argent'], ['news', 'Annonces']].map(([id, label]) => (
                <button type="button" key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>
              ))}
            </div>
            <div className="nf-list" key={tab}>
              {shown.length === 0 && (
                <div className="nf-empty"><BellIcon width={40} height={40} /><p>Aucune notification pour le moment.</p></div>
              )}
              {shown.map((n, i) => (
                <article className="nf-item" style={{ '--i': Math.min(i, 8) }} key={n.id}>
                  {n.image_url && <img src={notifImageUrl(n.image_url)} alt="" loading="lazy" />}
                  {n.kind ? (
                    <TxCard n={n} onOpen={(a) => { setOpen(false); onAction?.(a) }} />
                  ) : (
                    <div className="nf-news">
                      <small>{dateFr.format(new Date(n.created_at))}</small>
                      <strong>{n.title}</strong>
                      <p>{n.body}</p>
                    </div>
                  )}
                  <div className="nf-reacts">
                    {REACTIONS.map(({ key, emoji }) => (
                      <button type="button" key={key} className={n.myReaction === key ? 'on' : ''} aria-pressed={n.myReaction === key} onClick={() => react(n, key)}>
                        {emoji}
                        {n.reactions?.[key] > 0 && <span>{n.reactions[key]}</span>}
                      </button>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
