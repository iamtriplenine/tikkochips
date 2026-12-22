import { enablePush } from '../push' // TIKKO-ADMINALERT-V1
// Fenêtre d'assistance côté utilisateur — TIKKO-SUPPORT-V1
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { fetchSupport, sendSupport, getToken } from '../api'
import { CloseIcon } from './icons'
import { SupportMessages } from './AdminSupport'
import { AttachImage } from './imageTools'

export default function SupportChat({ onClose }) {
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [image, setImage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    const load = () => fetchSupport(getToken()).then((r) => alive && setMessages(r.messages || [])).catch(() => {})
    load()
    const t = setInterval(load, 8000)
    return () => { alive = false; clearInterval(t) }
  }, [])

  const send = async (e) => {
    e.preventDefault()
    if (!text.trim() && !image) return
    enablePush()
    setBusy(true); setError('')
    try {
      const r = await sendSupport(getToken(), text, image)
      setMessages(r.messages || [])
      setText('')
      setImage('')
    } catch (err) { setError(err.message) }
    setBusy(false)
  }

  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <form className="sheet glass sp-sheet" onClick={(e) => e.stopPropagation()} onSubmit={send}>
        <div className="sp-head">
          <h2 className="section-title">Assistance</h2>
          <button type="button" className="sp-x" onClick={onClose} aria-label="Fermer"><CloseIcon width={16} height={16} /></button>
        </div>
        <SupportMessages messages={messages} mine="user" empty="Écris ton message, l'équipe te répondra ici." />
        {error && <p className="admin-error">{error}</p>}
        <AttachImage image={image} onChange={setImage} onError={setError} />
        <div className="sp-send">
          <textarea className="field" rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ton message…" />
          <button className="btn-primary" disabled={busy || (!text.trim() && !image)}>{busy ? '…' : 'Envoyer'}</button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
