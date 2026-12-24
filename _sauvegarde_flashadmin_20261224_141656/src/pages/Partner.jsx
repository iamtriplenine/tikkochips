// TIKKO-FLASH-V1 : écran partenaire (cagnotte flash d'une semaine)
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { fetchFlash, fetchTeam, getToken } from '../api'
import { CloseIcon, CopyIcon, ShareIcon } from '../components/icons'
import { BRAND, CURRENCY } from '../config'

const fmt = new Intl.NumberFormat('fr-FR')
const money = (n) => `${fmt.format(n)}${CURRENCY}`

export function FlashIcon(props) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M13.5 2 4 14h6.5L9.5 22 20 9.5h-6.8L13.5 2z" />
    </svg>
  )
}

function timeLeft(end) {
  const ms = new Date(end) - Date.now()
  if (ms <= 0) return 'Offre terminée'
  const h = Math.floor(ms / 36e5)
  return h < 1 ? 'Se termine dans moins d’une heure' : `Se termine dans ${Math.floor(h / 24)} j ${h % 24} h`
}

export default function Partner({ onClose }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [help, setHelp] = useState(false)

  useEffect(() => {
    fetchFlash(getToken())
      .then(setData)
      .catch(async (e) => {
        // En local, tant que le backend n'est pas en ligne : aperçu avec des valeurs d'exemple
        if (!import.meta.env.DEV) return setError(e.message)
        const team = await fetchTeam(getToken()).catch(() => null)
        setData({ total: 1000000, rates: [50, 60, 70, 80, 90, 100], remaining: 1000000, count: 0, wallet: 0, refCode: team?.refCode, preview: true })
      })
  }, [])

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  const link = data?.refCode ? `${window.location.origin}/?flash=${data.refCode}` : ''
  const ended = !!data && (data.remaining <= 0 || (!!data.endsAt && new Date(data.endsAt) <= Date.now()))

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      /* le lien reste sélectionnable */
    }
  }
  const share = () => {
    const text = `Rejoins ${BRAND} avec mon lien :`
    if (navigator.share) navigator.share({ title: BRAND, text, url: link }).catch(() => {})
    else window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${link}`)}`, '_blank')
  }

  return createPortal(
    <div className="pay-screen">
      <header className="admin-top">
        <div className="admin-head">
          <h2 className="section-title">Partenaire Flash</h2>
          <button type="button" className="icon-btn" aria-label="Fermer" onClick={onClose}>
            <CloseIcon width={20} height={20} />
          </button>
        </div>
      </header>
      <div className="fl-body">
        {error && <p className="admin-error">{error}</p>}
        {!data && !error && <p className="muted small">Chargement…</p>}
        {data && (
          <>
            <section className="fl-hero">
              <button type="button" className="fl-help" aria-label="Comment ça marche" onClick={() => setHelp(true)}>?</button>
              <div className="fl-top">
                <FlashIcon width={46} height={46} />
                <p>{ended ? 'Cagnotte fermée' : 'Cagnotte à partager'}</p>
                <strong>{money(data.remaining)}</strong>
                <div className="fl-bar"><i style={{ width: `${(data.remaining / data.total) * 100}%` }} /></div>
                <p className="small">
                  {data.preview ? 'Aperçu local' : data.remaining <= 0 ? 'Cagnotte épuisée' : timeLeft(data.endsAt)}
                </p>
              </div>
              <div className="fl-bottom">
                <div className="fl-wallet">
                  <div>
                    <p>Mon portefeuille Flash</p>
                    <p className="small">{data.count} filleul{data.count > 1 ? 's' : ''} avec un dépôt</p>
                  </div>
                  <strong>{money(data.wallet)}</strong>
                </div>
                {!ended && (
                  <>
                    <p className="small">
                      Gagne un pourcentage du premier dépôt de chaque filleul inscrit avec ton lien.
                    </p>
                    <div className="fl-rates">
                      {(data.rates || []).map((rate, i, all) => (
                        <span key={rate} className={i === Math.min(data.count, all.length - 1) ? 'is-next' : ''}>
                          <b>{rate} %</b>
                          {i + 1 === all.length ? `${i + 1}e et +` : i ? `${i + 1}e` : '1er'}
                        </span>
                      ))}
                    </div>
                    <p className="ref-link">{link || '…'}</p>
                    <div className="ref-actions">
                      <button type="button" className="btn-primary" onClick={copy} disabled={!link}>
                        <CopyIcon width={18} height={18} /> {copied ? 'Copié' : 'Copier'}
                      </button>
                      <button type="button" className="btn-primary btn-ghost" onClick={share} disabled={!link}>
                        <ShareIcon width={18} height={18} /> Partager
                      </button>
                    </div>
                  </>
                )}
              </div>
            </section>
          </>
        )}
      </div>
      {help && (
        <div className="fl-help-back" onClick={() => setHelp(false)}>
          <div className="fl-help-box" role="dialog" aria-modal="true" aria-label="Comment ça marche" onClick={(e) => e.stopPropagation()}>
            <h3>Comment ça marche ?</h3>
            <ol>
              <li>Partage ton lien Partenaire.</li>
              <li>Ton filleul s’inscrit avec ce lien et fait son premier dépôt.</li>
              <li>Une fois le dépôt validé, tu gagnes un pourcentage : 50 % pour le 1er filleul, puis 60 %, 70 %, 80 %, 90 %, et 100 % à partir du 6e.</li>
              <li>Ton gain arrive sur ton portefeuille Flash et il est retiré de la cagnotte.</li>
              <li>L’offre s’arrête après 7 jours ou quand la cagnotte est vide.</li>
              <li>Ce système est séparé du parrainage Équipe.</li>
            </ol>
            <button type="button" className="btn-primary" onClick={() => setHelp(false)}>J’ai compris</button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}
