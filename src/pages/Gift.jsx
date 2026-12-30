import TopBar from '../components/TopBar' // TIKKO-TOPBAR-V1
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { claimGift, fetchGiftInfo, getToken } from '../api'
import './Gift.css' // TIKKO-CADEAU-V2
import TelegramIcon from '../components/TelegramIcon'
import { CURRENCY } from '../config'

const fmt = new Intl.NumberFormat('fr-FR')

export default function Gift({ onUpdate, onClose }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [won, setWon] = useState(null)
  const [telegram, setTelegram] = useState('')

  useEffect(() => {
    fetchGiftInfo()
      .then((r) => setTelegram(r.telegram || ''))
      .catch(() => {})
  }, [])

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  const send = async (e) => {
    e?.preventDefault()
    if (busy || !code.trim()) return
    setBusy(true)
    setError('')
    try {
      const r = await claimGift(getToken(), code.trim())
      onUpdate?.(r.user)
      setWon(r.amount)
      setCode('')
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  return createPortal(
    <div className="gf">
      <TopBar title="Cadeaux" onBack={onClose} />

      <div className={`gf-stage${won ? ' is-open' : ''}${busy ? ' is-busy' : ''}`}>
        {won && Array.from({ length: 24 }, (_, i) => <s key={i} style={{ '--a': `${i * 15}deg`, '--d': `${90 + (i % 3) * 34}px` }} />)}
        <div className="gf-box" aria-hidden="true"><i className="gf-lid" /><i className="gf-body" /></div>
      </div>

      {won ? (
        <div className="gf-win" role="status">
          <span>Félicitations, tu as gagné</span>
          <strong>+{fmt.format(won)} {CURRENCY}</strong>
          <p>Ajouté à ton solde réel et à ton historique des gains.</p>
          <button type="button" className="gf-go" onClick={() => setWon(null)}>Entrer un autre code</button>
        </div>
      ) : (
        <form className="gf-ticket" onSubmit={send}>
          <label htmlFor="gf-code">Ton code cadeau</label>
          <input
            id="gf-code"
            placeholder="• • • • • •"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={32}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^A-Za-z0-9_-]/g, ''))}
          />
          {error && <p className="gf-error" role="alert">{error}</p>}
          <button className="gf-go" disabled={busy || !code.trim()}>{busy ? 'Ouverture…' : 'Ouvrir mon cadeau'}</button>
          <p>Places limitées : premiers arrivés, premiers servis.</p>
        </form>
      )}

      {telegram ? (
        <a className="gf-tg" href={telegram} target="_blank" rel="noopener noreferrer" data-track="Telegram cadeaux">
          <i><TelegramIcon width={22} height={22} /></i>
          <span><strong>Trouver des codes</strong><small>Ils sont publiés sur notre Telegram</small></span>
          <b>→</b>
        </a>
      ) : (
        <p className="gf-soon">Le lien du groupe Telegram sera bientôt disponible.</p>
      )}
    </div>,
    document.body,
  )
}
