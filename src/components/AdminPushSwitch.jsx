import { useState } from 'react'
import { enablePush } from '../push'

export default function AdminPushSwitch() {
  const read = () => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
  const [state, setState] = useState(read)
  const [done, setDone] = useState(false)

  if (state === 'unsupported') return <p className="muted small">Ajoutez l’application à l’écran d’accueil pour recevoir les alertes.</p>
  if (state === 'denied') return <p className="admin-error">Notifications bloquées : autorisez-les dans les réglages de ce site.</p>
  return (
    <button type="button" className="btn-ghost" onClick={async () => { await enablePush({ force: true }); setState(read()); setDone(read() === 'granted') }}>
      {done ? '✅ Alertes activées sur cet appareil' : '🔔 Activer les alertes admin sur cet appareil'}
    </button>
  )
}
