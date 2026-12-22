import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { BellIcon, CloseIcon } from './icons'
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
    <div className="tx-card">
      <div className="tx-head">
        <span className={`tx-ico ${ok ? 'ok' : 'ko'}`}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ok ? 'M5 12.5l4.5 4.5L19 7.5' : 'M6 6l12 12M18 6L6 18'} /></svg>
        </span>
        <div>
          <strong>{n.title}</strong>
          <p className="small" style={{ whiteSpace: 'pre-line' }}>{n.body}</p>
        </div>
      </div>
      <dl className="tx-rows">
        {rows.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <button type="button" className="tx-btn" onClick={() => onOpen(n.action)}>{isWd ? 'Voir mes retraits' : 'Voir mes recharges'}</button>
    </div>
  )
}

export default function NotifBell({ onAction }) {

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

  return (
    <>
      <button type="button" className="icon-btn" aria-label="Notifications" onClick={openSheet}>
        <BellIcon width={22} height={22} />
        {unread > 0 && <span className="dot notif-dot" />}
      </button>
      {open &&
        createPortal(
          <div className="sheet-backdrop notif-backdrop" onClick={() => setOpen(false)}>
            <div className="sheet glass notif-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="admin-user-top">
                <h2 className="section-title">Notifications</h2>
                <button type="button" className="icon-btn" aria-label="Fermer" onClick={() => setOpen(false)}>
                  <CloseIcon width={18} height={18} />
                </button>
              </div>
              {list.length === 0 && <p className="muted small">Aucune notification pour le moment.</p>}
              {list.map((n) => (
                <div className={`notif-item${n.color ? ` notif-${n.color}` : ''}${n.kind ? ' is-tx' : ''}`} key={n.id}>
                  {n.image_url && <img className="notif-img" src={notifImageUrl(n.image_url)} alt="" loading="lazy" />}
                  {n.kind ? (
                    <TxCard n={n} onOpen={(a) => { setOpen(false); onAction?.(a) }} />
                  ) : (
                    <>
                      <strong>{n.title}</strong>
                      <p className="small" style={{ whiteSpace: 'pre-line' }}>{n.body}</p>
                    </>
                  )}
                  <span className="muted small">{dateFr.format(new Date(n.created_at))}</span>
                  <div className="notif-reacts">
                    {REACTIONS.map(({ key, emoji }) => {
                      const count = n.reactions?.[key] || 0
                      const active = n.myReaction === key
                      return (
                        <button
                          type="button"
                          key={key}
                          className={`notif-react${active ? ' is-active' : ''}`}
                          aria-pressed={active}
                          onClick={() => react(n, key)}
                        >
                          <span className="notif-react-emo">{emoji}</span>
                          {count > 0 && <span className="notif-react-n">{count}</span>}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
