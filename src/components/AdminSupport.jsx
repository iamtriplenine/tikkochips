// Onglet Assistance du panel admin — TIKKO-SUPPORT-V1
import { useEffect, useRef, useState } from 'react'
import { adminSupportThreads, adminSupportThread, adminSupportReply, mediaUrl } from '../api'
import { ChevronIcon } from './icons'
import { AttachImage } from './imageTools'

const when = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

export function SupportMessages({ messages, mine, empty }) {
  const end = useRef(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [messages.length])
  return (
    <div className="sp-list">
      {!messages.length && <p className="muted small sp-empty">{empty}</p>}
      {messages.map((m) => {
        const isMine = mine === 'admin' ? m.from_admin : !m.from_admin
        return (
          <div key={m.id} className={`sp-msg${isMine ? ' is-mine' : ''}`}>
            {m.image_url && <img className="sp-img" src={mediaUrl(m.image_url)} alt="" loading="lazy" />}
            {m.body && <p>{m.body}</p>}
            <span>{when.format(new Date(m.created_at))}</span>
          </div>
        )
      })}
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

  const reply = async (e) => {
    e.preventDefault()
    if ((!text.trim() && !image) || !open) return
    setBusy(true); setError('')
    try {
      const r = await adminSupportReply(code, open.id, text, image)
      setMessages(r.messages || [])
      setText('')
      setImage('')
    } catch (err) { setError(err.message) }
    setBusy(false)
  }

  if (open) {
    return (
      <section>
        <button type="button" className="sp-back" onClick={() => { setOpen(null); setMessages([]) }}>
          <ChevronIcon width={16} height={16} style={{ transform: 'rotate(180deg)' }} /> Conversations
        </button>
        <h3 className="admin-sub">{open.name} <span className="muted small">{open.contact}</span></h3>
        <SupportMessages messages={messages} mine="admin" empty="Aucun message." />
        {error && <p className="admin-error">{error}</p>}
        <AttachImage image={image} onChange={setImage} onError={setError} />
        <form className="sp-send" onSubmit={reply}>
          <textarea className="field" rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ta réponse…" />
          <button className="btn-primary" disabled={busy || (!text.trim() && !image)}>{busy ? '…' : 'Répondre'}</button>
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
