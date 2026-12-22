import { useEffect, useState } from 'react'
import { adminSendPush, adminPushTemplates, adminDeletePushTemplate } from '../api'

// TIKKO-PUSHTPL-V1 : tout message push envoye a un client est enregistre et reste reutilisable, pour tous les clients.
export default function UserPush({ code, contact }) {
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [templates, setTemplates] = useState([])

  const load = () => adminPushTemplates(code).then((r) => setTemplates(r.templates || [])).catch(() => {})
  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const deliver = async (t, b, clearFields) => {
    setBusy(true)
    setMsg('')
    try {
      const r = await adminSendPush(code, { title: t, body: b, all: false, phones: [contact] })
      if (r.sent && clearFields) { setTitle(''); setText('') }
      setMsg(r.sent ? 'Notification push envoyée.' : 'Non reçue : ce client n’a pas activé les notifications.')
      load()
    } catch (e) {
      setMsg(e.message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async (id) => {
    if (!window.confirm('Supprimer ce message enregistré ?')) return
    try {
      await adminDeletePushTemplate(code, id)
      await load()
    } catch (e) {
      setMsg(e.message)
    }
  }

  return (
    <>
      <input className="ud3-input" maxLength={80} placeholder="Titre" value={title} onChange={(e) => setTitle(e.target.value)} />
      <textarea className="ud3-input" rows={3} maxLength={500} placeholder="Message" value={text} onChange={(e) => setText(e.target.value)} />
      <button type="button" className="btn-primary ud3-btn" disabled={busy || !title.trim() || !text.trim()} onClick={() => deliver(title, text, true)}>{busy ? 'Envoi…' : 'Envoyer le push'}</button>
      {msg && <p className="small">{msg}</p>}
      {templates.length > 0 && (
        <>
          <span className="ud3-label">Messages enregistrés</span>
          <p className="muted small" style={{ margin: 0 }}>Appuie sur un message pour le modifier avant l’envoi.</p>
          <div className="pt-list">
            {templates.map((t) => (
              <div className="pt-item" key={t.id}>
                <div className="pt-text" onClick={() => { setTitle(t.title); setText(t.body) }}>
                  <strong className="pt-title">{t.title}</strong>
                  <span className="pt-body">{t.body}</span>
                </div>
                <div className="pt-actions">
                  <button type="button" className="btn-primary ud3-btn" disabled={busy} onClick={() => deliver(t.title, t.body, false)}>Envoyer</button>
                  <button type="button" className="btn-ghost ud3-btn" disabled={busy} onClick={() => remove(t.id)}>Supprimer</button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  )
}
