// TIKKO-FLASH-V3 : panneau admin du bouton Partenaire (remise à zéro)
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { adminFlashReset } from '../api'

export default function AdminFlash({ code, onClose }) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const reset = async () => {
    setBusy(true)
    setMessage('')
    try {
      await adminFlashReset(code)
      setMessage('C’est fait : cagnotte à 1 000 000 et nouveau compte à rebours de 7 jours.')
    } catch (e) {
      setMessage(e.message)
    }
    setBusy(false)
    setConfirm(false)
  }

  return createPortal(
    <div className="fl-help-back" onClick={onClose}>
      <div className="fl-help-box" role="dialog" aria-modal="true" aria-label="Admin Partenaire" onClick={(e) => e.stopPropagation()}>
        <h3>Admin Partenaire</h3>
        <p className="small">
          {confirm
            ? 'Confirmer ? Les filleuls et les gains Partenaire seront effacés définitivement.'
            : 'Remet à zéro les filleuls et les portefeuilles Flash, la cagnotte et les 7 jours.'}
        </p>
        {message && <p className="small">{message}</p>}
        <button type="button" className="btn-primary" disabled={busy} onClick={confirm ? reset : () => setConfirm(true)}>
          {busy ? 'Patiente…' : confirm ? 'Oui, tout effacer' : 'Tout remettre à zéro'}
        </button>
        <button type="button" className="btn-primary btn-ghost" onClick={onClose}>Fermer</button>
      </div>
    </div>,
    document.body,
  )
}
