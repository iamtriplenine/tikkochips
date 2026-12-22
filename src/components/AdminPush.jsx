import { useState } from 'react'
import { adminSendPush } from '../api'
import UserPicker from './UserPicker'

export default function PushTab({ code }) {
  const [target, setTarget] = useState('all')
  const [picked, setPicked] = useState([])
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [busy, setBusy] = useState(false)

  const send = async (e) => {
    e.preventDefault()
    setError('')
    setOk('')
    setBusy(true)
    try {
      const r = await adminSendPush(code, { title, body: text, all: target === 'all', phones: target === 'some' ? picked.map((u) => u.contact) : [] })
      setOk(`Push envoyé à ${r.sent} appareil(s).${r.unknown?.length ? ` Numéros introuvables : ${r.unknown.join(', ')}` : ''}`)
      setTitle('')
      setText('')
      setPicked([])
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="admin-form" onSubmit={send}>
      <p className="muted small">Notification push uniquement : elle arrive sur le téléphone, sans apparaître dans la liste des notifications de l’application.</p>
      <div className="ud-tabs">
        <button type="button" className={`ud-tab${target === 'all' ? ' on' : ''}`} onClick={() => setTarget('all')}>Tout le monde</button>
        <button type="button" className={`ud-tab${target === 'some' ? ' on' : ''}`} onClick={() => setTarget('some')}>Certaines personnes</button>
      </div>
      {target === 'some' && (
        <UserPicker code={code} picked={picked} onChange={setPicked} />
      )}
      <input className="field" maxLength={80} placeholder="Titre" value={title} onChange={(e) => setTitle(e.target.value)} />
      <textarea className="field" rows={4} maxLength={500} placeholder="Message" value={text} onChange={(e) => setText(e.target.value)} />
      {error && <p className="admin-error">{error}</p>}
      {ok && <p className="small">{ok}</p>}
      <button className="btn-primary" disabled={busy || !title.trim() || !text.trim() || (target === 'some' && !picked.length)}>
        {busy ? 'Envoi…' : 'Envoyer le push'}
      </button>
    </form>
  )
}
