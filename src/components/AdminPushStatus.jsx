import { useEffect, useState } from 'react'
import { adminPushStatus } from '../api'

export default function PushStatusCard({ code, userId }) {
  const [s, setS] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = () => adminPushStatus(code, userId, false).then(setS).catch((e) => setError(e.message))
    load()
    const t = setInterval(load, 10000)
    return () => clearInterval(t)
  }, [code, userId])

  return (
    <div className="ud3-card act">
      <span className="ud3-k">Notifications push</span>
      <strong className="ud3-v">{error ? '—' : !s ? '…' : s.active ? '✅ Activées' : '❌ Non activées'}</strong>
      {s && !s.active && (
        <button type="button" className="btn-primary" disabled={s.requested} onClick={() => adminPushStatus(code, userId, true).then(setS).catch((e) => setError(e.message))}>
          {s.requested ? 'Demande envoyée' : 'Envoyer la demande'}
        </button>
      )}
      {error && <span className="admin-error">{error}</span>}
    </div>
  )
}
