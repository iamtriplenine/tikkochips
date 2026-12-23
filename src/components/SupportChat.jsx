import { enablePush } from '../push' // TIKKO-ADMINALERT-V1
// Fenêtre d'assistance côté utilisateur — TIKKO-SUPPORT-V1
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { fetchSupport, sendSupport, deleteSupport, getToken } from '../api' // TIKKO-MSGDEL-V1
import { CloseIcon } from './icons'
import { SupportMessages, ReplyBar } from './AdminSupport'
import { AttachImage } from './imageTools'
import VoiceNote from './VoiceNote' // TIKKO-VOICE-V1

export default function SupportChat({ onClose }) {
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [image, setImage] = useState('')
  const [audio, setAudio] = useState('')
  const [replyTo, setReplyTo] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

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
    if (!text.trim() && !image && !audio) return
    enablePush()
    setBusy(true); setError('')
    try {
      const r = await sendSupport(getToken(), text, image, audio, replyTo?.id)
      setMessages(r.messages || [])
      setText('')
      setImage('')
      setAudio('')
      setReplyTo(null)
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
        <SupportMessages onDelete={remove} onReply={setReplyTo} messages={messages} mine="user" empty="Écris ton message, l'équipe te répondra ici." />
        {error && <p className="admin-error">{error}</p>}
        <ReplyBar message={replyTo} onCancel={() => setReplyTo(null)} />
        <AttachImage image={image} onChange={setImage} onError={setError} />
        <VoiceNote audio={audio} onChange={setAudio} onError={setError} />
        <div className="sp-send">
          <textarea className="field" rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ton message…" />
          <button className="btn-primary" disabled={busy || (!text.trim() && !image && !audio)}>{busy ? '…' : 'Envoyer'}</button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
