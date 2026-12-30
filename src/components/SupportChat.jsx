import { enablePush } from '../push' // TIKKO-ADMINALERT-V1
// Fenêtre d'assistance côté utilisateur — TIKKO-SUPPORT-V1
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { fetchSupport, sendSupport, deleteSupport, getToken } from '../api' // TIKKO-MSGDEL-V1
import { CloseIcon } from './icons'
import { SupportMessages, ReplyBar } from './AdminSupport'
import './SupportChat.css' // TIKKO-SUPPORT-UI-V2

export default function SupportChat({ onClose }) {
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // TIKKO-SUPPORT-UI-V2 : 0 = rien, 1 = trois points, 2 = message d'attente
  const [wait, setWait] = useState(0)
  const answered = !!messages[messages.length - 1]?.from_admin

  useEffect(() => {
    if (wait !== 1) return
    const t = setTimeout(() => setWait(2), 15000)
    return () => clearTimeout(t)
  }, [wait])

  useEffect(() => {
    let alive = true
    const load = () => fetchSupport(getToken()).then((r) => alive && setMessages(r.messages || [])).catch(() => {})
    load()
    const t = setInterval(load, 8000)
    return () => { alive = false; clearInterval(t) }
  }, [])

  const remove = async (m) => {
    if (!window.confirm('Supprimer ce message ?')) return
    setError('')
    try {
      const r = await deleteSupport(getToken(), m.id)
      setMessages(r.messages || [])
      setReplyTo((x) => (x?.id === m.id ? null : x))
    } catch (err) { setError(err.message) }
  }

  const send = async (e) => {
    e.preventDefault()
    if (!text.trim()) return
    enablePush()
    setBusy(true); setError('')
    try {
      const r = await sendSupport(getToken(), text, '', '', replyTo?.id)
      setMessages(r.messages || [])
      setText('')
      setReplyTo(null)
      setWait(1)
    } catch (err) { setError(err.message) }
    setBusy(false)
  }

  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <form className="sheet sp-sheet tv-chat" onClick={(e) => e.stopPropagation()} onSubmit={send}>
        <div className="sp-head">
          <img className="tv-avatar" src="/icon-192.png" alt="" />
          <div className="tv-title">
            <h2>Assistance Tavixx</h2>
            <small>Notre équipe te répond ici</small>
          </div>
          <button type="button" className="sp-x" onClick={onClose} aria-label="Fermer"><CloseIcon width={16} height={16} /></button>
        </div>
        <SupportMessages onDelete={remove} onReply={setReplyTo} messages={messages} typing={wait === 1 && !answered} waiting={wait === 2 && !answered} mine="user" empty="Écris ton message, l'équipe te répondra ici." />
        {error && <p className="admin-error">{error}</p>}
        <ReplyBar message={replyTo} onCancel={() => setReplyTo(null)} />
        <div className="sp-send">
          <textarea className="field" rows={1} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ton message…" />
          <button className="btn-primary" aria-label="Envoyer" disabled={busy || (!text.trim()}>{busy ? '…' : <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M3 20.5 21 12 3 3.5V10l11 2-11 2z" /></svg>}</button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
