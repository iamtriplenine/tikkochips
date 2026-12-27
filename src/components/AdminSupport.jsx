// Onglet Assistance du panel admin — TIKKO-SUPPORT-V1
import { useEffect, useRef, useState } from 'react'
import { adminSupportThreads, adminSupportThread, adminSupportReply, adminSupportDelete, mediaUrl } from '../api' // TIKKO-MSGDEL-V1
import { ChevronIcon } from './icons'
import { AttachImage } from './imageTools'
import VoiceNote from './VoiceNote' // TIKKO-VOICE-V1

const when = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

const excerpt = (body, image, audio) => body || (audio ? 'Message vocal' : image ? 'Image' : '')

export function ReplyBar({ message, onCancel }) {
  if (!message) return null
  return (
    <div className="sp-replybar">
      <span>Réponse à : {excerpt(message.body, message.image_url, message.audio_url)}</span>
      <button type="button" aria-label="Annuler la réponse" onClick={onCancel}>×</button>
    </div>
  )
}

export function SupportMessages({ messages, mine, empty, onReply, onDelete, typing, waiting }) {
  const end = useRef(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [messages.length, typing, waiting])
  return (
    <div className="sp-list">
      {!messages.length && <p className="muted small sp-empty">{empty}</p>}
      {messages.map((m) => {
        const isMine = mine === 'admin' ? m.from_admin : !m.from_admin
        return (
          <div key={m.id} id={`sp-${m.id}`} className={`sp-msg${isMine ? ' is-mine' : ''}`}>
            {m.reply_to && (
              <button type="button" className="sp-quote" onClick={() => document.getElementById(`sp-${m.reply_to}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })}>
                <b>{(mine === 'admin') === m.reply_from_admin ? 'Toi' : mine === 'admin' ? 'Client' : 'Assistance'}</b>
                {excerpt(m.reply_body, m.reply_has_image, m.reply_has_audio)}
              </button>
            )}
            {m.audio_url && <audio className="sp-audio" controls preload="metadata" src={mediaUrl(m.audio_url)} />}
            {m.image_url && <img className="sp-img" src={mediaUrl(m.image_url)} alt="" loading="lazy" />}
            {m.body && <p>{m.body}</p>}
            <span>{when.format(new Date(m.created_at))}</span>
            <div className="sp-actions">
              {onDelete && (mine === 'admin' || isMine) && <button type="button" className="sp-reply" onClick={() => onDelete(m)}>Supprimer</button>}
              {onReply && <button type="button" className="sp-reply" onClick={() => onReply(m)}>Répondre</button>}
            </div>
          </div>
        )
      })}
      {typing && ( /* TIKKO-SUPPORT-UI-V2 */
        <div className="sp-msg sp-typing" role="status" aria-label="En train d'écrire"><i /><i /><i /></div>
      )}
      {waiting && <p className="muted small sp-wait">Message bien reçu. L'équipe te répondra ici.</p>}
      <div ref={end} />
    </div>
  )
}

export default function AdminSupport({ code }) {
  const [threads, setThreads] = useState([])
  const [open, setOpen] = useState(null)
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [image, setImage] = useState('')
  const [audio, setAudio] = useState('')
  const [replyTo, setReplyTo] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    const load = () => {
      adminSupportThreads(code).then((r) => alive && setThreads(r.threads || [])).catch((e) => alive && setError(e.message))
      if (open) adminSupportThread(code, open.id).then((r) => alive && setMessages(r.messages || [])).catch(() => {})
    }
    load()
    const t = setInterval(load, 10000)
    return () => { alive = false; clearInterval(t) }
  }, [code, open])

  const remove = async (m) => {
    if (!open || !window.confirm('Supprimer ce message pour toi et pour le client ?')) return
    setError('')
    try {
      const r = await adminSupportDelete(code, open.id, m.id)
      setMessages(r.messages || [])
      setReplyTo((x) => (x?.id === m.id ? null : x))
    } catch (err) { setError(err.message) }
  }

  const reply = async (e) => {
    e.preventDefault()
    if ((!text.trim() && !image && !audio) || !open) return
    setBusy(true); setError('')
    try {
      const r = await adminSupportReply(code, open.id, text, image, audio, replyTo?.id)
      setMessages(r.messages || [])
      setText('')
      setImage('')
      setAudio('')
      setReplyTo(null)
    } catch (err) { setError(err.message) }
    setBusy(false)
  }

  if (open) {
    return (
      <section>
        <button type="button" className="sp-back" onClick={() => { setOpen(null); setMessages([]); setText(''); setImage(''); setAudio(''); setReplyTo(null) }}>
          <ChevronIcon width={16} height={16} style={{ transform: 'rotate(180deg)' }} /> Conversations
        </button>
        <h3 className="admin-sub">{open.name} <span className="muted small">{open.contact}</span></h3>
        <SupportMessages onDelete={remove} onReply={setReplyTo} messages={messages} mine="admin" empty="Aucun message." />
        {error && <p className="admin-error">{error}</p>}
        <ReplyBar message={replyTo} onCancel={() => setReplyTo(null)} />
        <AttachImage image={image} onChange={setImage} onError={setError} />
        <VoiceNote audio={audio} onChange={setAudio} onError={setError} />
        <form className="sp-send" onSubmit={reply}>
          <textarea className="field" rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ta réponse…" />
          <button className="btn-primary" disabled={busy || (!text.trim() && !image && !audio)}>{busy ? '…' : 'Envoyer'}</button>
        </form>
      </section>
    )
  }

  return (
    <section>
      <h3 className="admin-sub">Messages d'assistance</h3>
      {error && <p className="admin-error">{error}</p>}
      {!threads.length && <p className="muted small">Aucun message pour le moment.</p>}
      <div className="admin-list">
        {threads.map((t) => (
          <button type="button" key={t.id} className="sp-thread" onClick={() => setOpen(t)}>
            <div className="sp-thread-top">
              <strong>{t.name}</strong>
              {t.unread > 0 && <span className="sp-badge">{t.unread}</span>}
            </div>
            <span className="muted small">{t.contact} · {when.format(new Date(t.last_at))}</span>
            <p className="sp-thread-last">{t.last_body}</p>
          </button>
        ))}
      </div>
    </section>
  )
}
