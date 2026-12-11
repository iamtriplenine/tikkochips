import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { claimGift, fetchGiftInfo, getToken } from '../api'
import { CheckIcon, CloseIcon, GiftIcon } from '../components/icons'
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
    <div className="pay-screen">
      <header className="admin-top">
        <div className="admin-head">
          <h2 className="section-title">Cadeaux</h2>
          <button type="button" className="icon-btn" aria-label="Fermer" onClick={onClose}>
            <CloseIcon width={20} height={20} />
          </button>
        </div>
      </header>

      <div className="admin-body">
        <div className="gift-hero">
          <span className={`gift-orb${won ? ' is-won' : ''}`}>
            {won ? <CheckIcon width={44} height={44} /> : <GiftIcon width={44} height={44} />}
          </span>
          {won ? (
            <>
              <strong className="gift-title">Félicitations !</strong>
              <span className="gift-amount">+{fmt.format(won)}{CURRENCY}</span>
              <p className="muted small">Le montant a été ajouté à ton solde réel et apparaît dans ton historique des gains.</p>
              <button type="button" className="btn-primary" onClick={() => setWon(null)}>
                Entrer un autre code
              </button>
            </>
          ) : (
            <>
              <strong className="gift-title">Tu as un code cadeau ?</strong>
              <p className="muted small">Saisis ton code ci-dessous. Les places sont limitées : les premiers arrivés sont servis en premier.</p>
              <form className="admin-form gift-form" onSubmit={send}>
                <input
                  className="field gift-input"
                  placeholder="CODE CADEAU"
                  autoCapitalize="characters"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={32}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/[^A-Za-z0-9_-]/g, ''))}
                />
                {error && <p className="admin-error" role="alert">{error}</p>}
                <button className="btn-primary" disabled={busy || !code.trim()}>
                  {busy ? 'Vérification…' : 'Récupérer mon cadeau'}
                </button>
              </form>
            </>
          )}
        </div>

        <section className="gift-telegram-card">
          <p className="gift-telegram-text">
            Rejoins le groupe Telegram pour recevoir les codes cadeaux. Les codes y sont publiés régulièrement et les places sont limitées !
          </p>
          {telegram ? (
            <a className="gift-telegram-btn" href={telegram} target="_blank" rel="noopener noreferrer" data-track="Telegram cadeaux">
              <TelegramIcon width={22} height={22} />
              <span>Rejoindre le groupe Telegram</span>
            </a>
          ) : (
            <p className="muted small">Le lien du groupe Telegram sera bientôt disponible.</p>
          )}
        </section>
      </div>
    </div>,
    document.body,
  )
}
