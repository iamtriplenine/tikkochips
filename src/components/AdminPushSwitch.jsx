import { useEffect, useState } from 'react'
import { enablePush, syncPush } from '../push'

// Alertes admin automatiques, sans bouton. Le navigateur impose une autorisation :
// elle est demandée au premier toucher dans le panneau admin si elle n'a pas encore été donnée.
export default function AdminPushSwitch() {
  const read = () => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
  const [state, setState] = useState(read)

  useEffect(() => {
    if (read() === 'granted') { syncPush(); return undefined }
    if (read() !== 'default') return undefined
    const ask = async () => { await enablePush({ force: true }); setState(read()) }
    document.addEventListener('click', ask, { once: true, capture: true })
    return () => document.removeEventListener('click', ask, { capture: true })
  }, [])

  if (state === 'denied') return <p className="admin-error">Alertes admin bloquées : autorisez les notifications dans les réglages de ce site.</p>
  if (state === 'unsupported') return <p className="muted small">Pour recevoir les alertes, ajoutez l’application à l’écran d’accueil.</p>
  return null
}
