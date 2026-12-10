import { useState } from 'react'
import { changePassword, getToken, updateProfile } from '../api'
import { CURRENCY } from '../config'

const fmt = new Intl.NumberFormat('fr-FR')

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  const last = parts.length > 1 ? parts[parts.length - 1][0] : ''
  return (parts[0][0] + last).toUpperCase()
}

function since(date) {
  if (!date) return null
  const d = new Date(date)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

export default function Profile({ me, onUpdate, onLogout }) {
  const [draft, setDraft] = useState(null)
  const [nameMsg, setNameMsg] = useState(null)
  const [nameBusy, setNameBusy] = useState(false)

  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [passMsg, setPassMsg] = useState(null)
  const [passBusy, setPassBusy] = useState(false)

  const nameValue = draft ?? me?.name ?? ''
  const member = since(me?.createdAt)

  const saveName = async () => {
    if (nameBusy) return
    const value = nameValue.trim()
    if (value.length < 2) {
      setNameMsg({ ok: false, text: 'Le nom doit avoir au moins 2 caractères.' })
      return
    }
    setNameBusy(true)
    setNameMsg(null)
    try {
      const r = await updateProfile(getToken(), { name: value })
      onUpdate(r.user)
      setDraft(null)
      setNameMsg({ ok: true, text: 'Nom mis à jour.' })
    } catch (e) {
      setNameMsg({ ok: false, text: e.message })
    }
    setNameBusy(false)
  }

  const savePassword = async () => {
    if (passBusy) return
    if (!current || !next) {
      setPassMsg({ ok: false, text: 'Remplis tous les champs.' })
      return
    }
    if (next.length < 8) {
      setPassMsg({ ok: false, text: 'Le nouveau mot de passe doit avoir 8 caractères minimum.' })
      return
    }
    if (next !== confirm) {
      setPassMsg({ ok: false, text: 'La confirmation ne correspond pas.' })
      return
    }
    setPassBusy(true)
    setPassMsg(null)
    try {
      await changePassword(getToken(), { current, next })
      setCurrent('')
      setNext('')
      setConfirm('')
      setPassMsg({ ok: true, text: 'Mot de passe modifié.' })
    } catch (e) {
      setPassMsg({ ok: false, text: e.message })
    }
    setPassBusy(false)
  }

  return (
    <main className="page profile">
      <h1 className="page-title">Profil</h1>

      <section className="glass card profile-head">
        <span className="avatar">{initials(me?.name)}</span>
        <div>
          <strong className="profile-name">{me?.name ?? '…'}</strong>
          <span className="muted small">{me?.contact ?? ''}</span>
        </div>
      </section>

      <section className="glass card profile-info">
        <div className="info-row">
          <span className="muted">Solde</span>
          <strong>
            {fmt.format(me?.balance ?? 0)}
            {CURRENCY}
          </strong>
        </div>
        <div className="info-row">
          <span className="muted">Téléphone</span>
          <strong>{me?.contact ?? '—'}</strong>
        </div>
        {member && (
          <div className="info-row">
            <span className="muted">Membre depuis</span>
            <strong>{member}</strong>
          </div>
        )}
      </section>

      <form
        className="glass card form"
        onSubmit={(e) => {
          e.preventDefault()
          saveName()
        }}
      >
        <h2>Modifier mon nom</h2>
        <label>
          <span>Nom complet</span>
          <input
            type="text"
            name="name"
            autoComplete="name"
            value={nameValue}
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
        <button type="submit" className="btn-primary" disabled={nameBusy}>
          {nameBusy ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        {nameMsg && (
          <p className={`form-msg${nameMsg.ok ? ' is-ok' : ''}`} role="alert">
            {nameMsg.text}
          </p>
        )}
      </form>

      <form
        className="glass card form"
        onSubmit={(e) => {
          e.preventDefault()
          savePassword()
        }}
      >
        <h2>Changer mon mot de passe</h2>
        <label>
          <span>Mot de passe actuel</span>
          <input
            type="password"
            name="current"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </label>
        <label>
          <span>Nouveau mot de passe</span>
          <input
            type="password"
            name="next"
            autoComplete="new-password"
            placeholder="8 caractères minimum"
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        </label>
        <label>
          <span>Confirmer le nouveau mot de passe</span>
          <input
            type="password"
            name="confirm"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </label>
        <button type="submit" className="btn-primary" disabled={passBusy}>
          {passBusy ? 'Modification…' : 'Changer le mot de passe'}
        </button>
        {passMsg && (
          <p className={`form-msg${passMsg.ok ? ' is-ok' : ''}`} role="alert">
            {passMsg.text}
          </p>
        )}
      </form>

      <button type="button" className="btn-ghost btn-logout" onClick={onLogout}>
        Se déconnecter
      </button>
    </main>
  )
}