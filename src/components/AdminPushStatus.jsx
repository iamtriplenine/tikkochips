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

  const color = s?.installed ? '#22c55e' : '#ff2d3a' // TIKKO-INSTALLED-V1
  return (
    <>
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
    <div className="ud3-card act">
      <span className="ud3-k">Écran d’accueil</span>
      <strong className="ud3-v" style={s ? { color } : undefined}>
        {s && <span aria-hidden="true" style={{ display: 'inline-block', width: 10, height: 10, marginRight: 8, borderRadius: '50%', background: color }} />}
        {error ? '—' : !s ? '…' : s.installed ? 'Installée' : 'Navigateur'}
      </strong>
    </div>
    </>
  )
}
