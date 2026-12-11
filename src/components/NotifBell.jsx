import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { BellIcon, CloseIcon } from './icons'
import { fetchNotifications, markNotificationsRead, getToken } from '../api'

const dateFr = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

// Cloche de notifications : point rouge animé seulement s'il y a du non lu
export default function NotifBell() {
  const [list, setList] = useState([])
  const [unread, setUnread] = useState(0)
  const [open, setOpen] = useState(false)

  const load = useCallback(() => {
    const token = getToken()
    if (!token) return
    fetchNotifications(token)
      .then((r) => {
        setList(r.notifications || [])
        setUnread(r.unread || 0)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    load()
    const timer = setInterval(load, 60000)
    return () => clearInterval(timer)
  }, [load])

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
                <div className="notif-item" key={n.id}>
                  <strong>{n.title}</strong>
                  <p className="small">{n.body}</p>
                  <span className="muted small">{dateFr.format(new Date(n.created_at))}</span>
                </div>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
