import { useEffect, useState } from 'react'
import { adminOnline } from '../api'

export default function OnlineNow({ code }) {
  const [list, setList] = useState(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const load = () => adminOnline(code).then((r) => setList(r.list || [])).catch(() => {})
    load()
    const timer = setInterval(load, 5000)
    return () => clearInterval(timer)
  }, [code])

  return (
    <>
      <button type="button" className="btn-ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
        🟢 En ligne : {list ? list.length : '…'} {open ? '▲' : '▼'}
      </button>
      {open && list && (
        <div className="admin-list">
          {list.length === 0 && <p className="muted small">Personne n’est connecté.</p>}
          {list.map((u) => (
            <div className="admin-item" key={u.id}>
              <span className="row-text">
                <strong>{u.name}</strong>
                <span className="muted small">{u.contact}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
