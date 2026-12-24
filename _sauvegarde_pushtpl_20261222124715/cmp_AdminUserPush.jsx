import { useState } from 'react'
import { adminSendPush } from '../api'

export default function UserPush({ code, contact }) {
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const send = async () => {
    setBusy(true)
    setMsg('')
    try {
      const r = await adminSendPush(code, { title, body: text, all: false, phones: [contact] })
      if (r.sent) { setTitle(''); setText('') }
      setMsg(r.sent ? 'Notification push envoyée.' : 'Non reçue : ce client n’a pas activé les notifications.')
    } catch (e) {
      setMsg(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <input className="ud3-input" maxLength={80} placeholder="Titre" value={title} onChange={(e) => setTitle(e.target.value)} />
      <textarea className="ud3-input" rows={3} maxLength={500} placeholder="Message" value={text} onChange={(e) => setText(e.target.value)} />
      <button type="button" className="btn-primary ud3-btn" disabled={busy || !title.trim() || !text.trim()} onClick={send}>{busy ? 'Envoi…' : 'Envoyer le push'}</button>
      {msg && <p className="small">{msg}</p>}
    </>
  )
}
