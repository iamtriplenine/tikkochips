import { useState } from 'react'
import BloomButton from '../components/BloomButton'
import { BRAND } from '../config'
import { login, register } from '../api'
import PhoneField, { buildPhone } from '../components/PhoneField'
import './Signup.css' // TIKKO-GENRE-V1

// Compte obligatoire : nom + numéro de téléphone + mot de passe.
// Bouton "Se connecter" pour ceux qui ont déjà un compte.
// Code parrain lu dans le lien (?ref=123456) et gardé même si la page est rechargée
function readRef() {
  try {
    const params = new URLSearchParams(window.location.search)
    const code = params.get('ref')
    if (code && /^\d{6}$/.test(code)) localStorage.setItem('tikko_ref', code)
    return { ref: localStorage.getItem('tikko_ref') || '' }
  } catch {
    return {}
  }
}

export default function Signup({ onEnter }) {
  const [mode, setMode] = useState('register')
  const [name, setName] = useState('')
  const [gender, setGender] = useState('')
  const [country, setCountry] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [slideKey, setSlideKey] = useState(0)

  const isRegister = mode === 'register'

  const fail = (message) => {
    setError(message)
    setSlideKey((k) => k + 1) // remet le curseur au départ
    setBusy(false)
  }

  const submit = async () => {
    if (busy) return
    if ((isRegister && !name.trim()) || !phone.trim() || !password || (isRegister && !confirm)) {
      fail('Remplis tous les champs.')
      return
    }
    if (isRegister && !gender) {
      fail('Choisis ton genre.')
      return
    }
    if (!country) {
      fail('Choisis ton pays.')
      return
    }
    if (isRegister && password !== confirm) {
      fail('Les mots de passe ne sont pas identiques.')
      return
    }
    const { contact, local } = buildPhone(country, phone)
    setBusy(true)
    setError('')
    try {
      const r = isRegister
        ? await register({ name, gender, contact, local, password, ...readRef() })
        : await login({ contact, local, password })
      onEnter(r.token, r.user)
    } catch (e) {
      fail(e.message)
    }
  }

  const switchMode = () => {
    setMode(isRegister ? 'login' : 'register')
    setConfirm('')
    setError('')
    setSlideKey((k) => k + 1)
  }

  return (
    <main className="page signup su">
      <header className="su-hero">
        <img className="su-logo" src="/icon-512.png" alt="" />
        <h1>{BRAND}</h1>
      </header>

      <form
        className="form su-card"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
        autoComplete="on"
      >
        <div className="su-tabs">
          {[['register', 'Créer un compte'], ['login', 'Connexion']].map(([id, label]) => (
            <button type="button" key={id} aria-pressed={mode === id} onClick={() => mode !== id && switchMode()}>
              {label}
            </button>
          ))}
        </div>
        {isRegister && (
          <label>
            <span>Nom complet</span>
            <input
              type="text"
              name="name"
              autoComplete="name"
              placeholder="Ex : Awa Traoré"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        )}
        {isRegister && (
          <div className="su-gender" role="radiogroup" aria-label="Genre">
            {[['M', 'Masculin', '♂'], ['F', 'Féminin', '♀']].map(([id, label, sign]) => (
              <button type="button" role="radio" key={id} aria-checked={gender === id} className={gender === id ? 'is-on' : ''} onClick={() => setGender(id)}>
                <b aria-hidden="true">{sign}</b>
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="phone-label">
          <span>Numéro de téléphone</span>
          <PhoneField country={country} onCountry={setCountry} phone={phone} onPhone={setPhone} />
        </div>
        <label>
          <span>Mot de passe</span>
          <input
            type="password"
            name="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            placeholder={isRegister ? '8 caractères minimum' : '••••••••'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {isRegister && (
          <label>
            <span>Confirmer le mot de passe</span>
            <input
              type="password"
              name="confirm-password"
              autoComplete="new-password"
              placeholder="Retape le mot de passe"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </label>
        )}
        <BloomButton key={slideKey} label={isRegister ? 'Créer mon compte' : 'Me connecter'} onComplete={submit} />
        {error && (
          <p className="hint" role="alert">
            {error}
          </p>
        )}
      </form>
    </main>
  )
}
