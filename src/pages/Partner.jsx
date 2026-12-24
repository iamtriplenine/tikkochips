// TIKKO-FLASH-V1 : écran partenaire (cagnotte flash d'une semaine)
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { claimFlash, fetchFlash, fetchGiftInfo, fetchTeam, getToken } from '../api'
import './Partner.css'
import { CloseIcon, CopyIcon, LockIcon, ShareIcon } from '../components/icons'
import { BRAND, CURRENCY } from '../config'

const fmt = new Intl.NumberFormat('fr-FR')
const money = (n) => `${fmt.format(n)}${CURRENCY}`

// TIKKO-FLASH-V7 : son du decompte (genere par le navigateur, sans fichier audio)
let audio = null
export function primeSound() {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)()
    audio.resume()
  } catch {
    /* pas de son sur cet appareil */
  }
}
function beep(freq, length = 0.06) {
  if (!audio || audio.state !== 'running') return
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  const t = audio.currentTime
  osc.type = 'triangle'
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0.12, t)
  gain.gain.exponentialRampToValueAtTime(0.001, t + length)
  osc.connect(gain).connect(audio.destination)
  osc.start(t)
  osc.stop(t + length)
}

export function FlashIcon(props) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M13.5 2 4 14h6.5L9.5 22 20 9.5h-6.8L13.5 2z" />
    </svg>
  )
}

// TIKKO-FLASH-V3 : compte à rebours en direct
function Countdown({ end }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const s = Math.max(0, Math.floor((new Date(end) - now) / 1000))
  return <span className="fl-count">{Math.floor(s / 86400)}j {Math.floor(s / 3600) % 24}h {Math.floor(s / 60) % 60}min {s % 60}s</span>
}

export default function Partner({ onClose }) {
  const [telegram, setTelegram] = useState('') // TIKKO-TG-V1 : même lien que la section Cadeaux
  useEffect(() => {
    fetchGiftInfo()
      .then((r) => setTelegram(r?.telegram || ''))
      .catch(() => {})
  }, [])
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [help, setHelp] = useState(false)
  const [tab, setTab] = useState('mine') // TIKKO-FLASH-V4

  useEffect(() => {
    fetchFlash(getToken())
      .then(setData)
      .catch(async (e) => {
        // En local, tant que le backend n'est pas en ligne : aperçu avec des valeurs d'exemple
        if (!import.meta.env.DEV) return setError(e.message)
        const team = await fetchTeam(getToken()).catch(() => null)
        setData({ total: 1000000, rates: [50, 60, 70, 80, 90, 100], remaining: 1000000, count: 0, wallet: 0, endsAt: new Date(Date.now() + 7 * 864e5).toISOString(), refCode: team?.refCode, preview: true })
      })
  }, [])

  // TIKKO-FLASH-V5 : le bouton Retirer se deverrouille a la fin du compte a rebours
  const [, setUnlocked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!data?.endsAt) return
    const id = setTimeout(() => setUnlocked(true), Math.max(0, new Date(data.endsAt) - Date.now()) + 500)
    return () => clearTimeout(id)
  }, [data?.endsAt])

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  const link = data?.refCode ? `${window.location.origin}/?flash=${data.refCode}` : ''
  const ended = !!data && (data.remaining <= 0 || (!!data.endsAt && new Date(data.endsAt) <= Date.now()))

  // TIKKO-FLASH-V6 : bulle d'information du bouton Retirer
  const [bubble, setBubble] = useState('')
  useEffect(() => {
    if (!bubble) return
    const id = setTimeout(() => setBubble(''), 3000)
    return () => clearTimeout(id)
  }, [bubble])
  const tapClaim = () => {
    if (!canClaim) return setBubble('Le retrait se débloque à la fin du compte à rebours.')
    if (!data.wallet) return setBubble('Aucun gain à retirer pour le moment.')
    claim()
  }
  // TIKKO-FLASH-V7 : la cagnotte descend du total jusqu'au reste a chaque ouverture
  const [shown, setShown] = useState(null)
  const [counting, setCounting] = useState(false)
  useEffect(() => {
    if (!data) return
    const { total, remaining } = data
    let frame = 0
    let last = 0
    const wait = setTimeout(() => {
      if (remaining >= total) return setShown(remaining)
      setCounting(true)
      const start = performance.now()
      const step = (now) => {
        const p = Math.min(1, Math.max(0, (now - start) / 2600))
        setShown(Math.round(total - (total - remaining) * (1 - (1 - p) ** 3)))
        if (p < 1) {
          if (now - last > 90) {
            last = now
            beep(1500 - 700 * p)
          }
          frame = requestAnimationFrame(step)
        } else {
          beep(1320, 0.35)
          setCounting(false)
        }
      }
      frame = requestAnimationFrame(step)
    }, 600)
    return () => {
      clearTimeout(wait)
      cancelAnimationFrame(frame)
    }
  }, [data?.total, data?.remaining])
  const canClaim = !!data?.endsAt && new Date(data.endsAt) <= Date.now()
  const claim = async () => {
    setBusy(true)
    try {
      const r = await claimFlash(getToken())
      setData((d) => ({ ...d, wallet: 0 }))
      setNotice(`${money(r.amount)} envoyés sur ton solde En vérification.`)
    } catch (e) {
      setNotice(e.message)
    }
    setBusy(false)
  }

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
    else window.open(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`, '_blank')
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
              <Countdown end={data.endsAt} />
              <button type="button" className="fl-claim" onClick={tapClaim} disabled={busy} aria-disabled={!canClaim || !data.wallet}>
                {!canClaim && <LockIcon width={13} height={13} />} Retirer
              </button>
              {bubble && <p className="fl-bubble" role="status">{bubble}</p>}
              <div className="fl-top">
                <FlashIcon width={46} height={46} />
                <p>{ended ? 'Cagnotte fermée' : 'Cagnotte à partager'}</p>
                <strong className={counting ? 'fl-pot is-counting' : 'fl-pot'}>{money(shown ?? data.total)}</strong>
                {data.remaining < data.total && <p className="fl-taken">−{money(data.total - data.remaining)} déjà gagnés</p>}
                <div className="fl-bar"><i style={{ width: `${((shown ?? data.total) / data.total) * 100}%` }} /></div>
                <p className="small">
                  {data.preview ? 'Aperçu local' : data.remaining <= 0 ? 'Cagnotte épuisée' : ended ? 'Offre terminée' : 'Offre limitée à 7 jours'}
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
                {notice && <p className="small">{notice}</p>}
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
                    {telegram && (
                      <p className="fl-tg">
                        Plus d’infos sur la cagnotte dans le groupe, sur le <a href={telegram} target="_blank" rel="noopener noreferrer">canal Telegram</a>.
                      </p>
                    )}
                  </>
                )}
              </div>
            </section>

            <section className="fl-board">
              <div className="fl-tabs">
                <button type="button" className={tab === 'mine' ? 'is-on' : ''} onClick={() => setTab('mine')}>
                  Mes filleuls ({data.mine?.length || 0})
                </button>
                <button type="button" className={tab === 'all' ? 'is-on' : ''} onClick={() => setTab('all')}>
                  Classement ({data.ranking?.length || 0})
                </button>
              </div>

              {tab === 'mine' ? (
                !data.mine?.length ? (
                  <p className="muted small">Aucun filleul pour le moment. Partage ton lien.</p>
                ) : (
                  data.mine.map((f, i) => (
                    <div key={i} className="fl-row">
                      <div>
                        <b>{f.name}</b>
                        <small>{f.contact}</small>
                      </div>
                      {f.amount ? (
                        <strong>+{money(f.amount)}<small>{f.rate} %</small></strong>
                      ) : (
                        <small>{ended ? 'Aucun gain' : 'En attente du 1er dépôt'}</small>
                      )}
                    </div>
                  ))
                )
              ) : (
                <>
                  <p className="small">
                    {data.ranking?.length || 0} participant{data.ranking?.length > 1 ? 's' : ''} · {money(data.total - data.remaining)} gagnés sur {money(data.total)}
                  </p>
                  {!data.ranking?.length && <p className="muted small">Aucun participant pour le moment.</p>}
                  {data.ranking?.map((r, i) => (
                    <div key={i} className={r.isMe ? 'fl-row is-me' : 'fl-row'}>
                      <span className="fl-pos">{i + 1}</span>
                      <div>
                        <b>{r.name}{r.isMe ? ' (toi)' : ''}</b>
                        <small>{r.invited} filleul{r.invited > 1 ? 's' : ''} · {r.n} avec dépôt</small>
                      </div>
                      <strong>{money(r.amount)}</strong>
                    </div>
                  ))}
                </>
              )}
            </section>
          </>
        )}
      </div>
      {help && (
        <div className="fl-help-back" onClick={() => setHelp(false)}>
          <div className="fl-help-box" role="dialog" aria-modal="true" aria-label="Comment ça marche" onClick={(e) => e.stopPropagation()}>
            <h3>Comment ça marche ?</h3>
            <ol>
              <li>C’est une cagnotte publicitaire pour faire connaître la plateforme : c’est pour cela que 1 000 000 F ont été mis à disposition.</li>
              <li>Toutes les informations sur la cagnotte sont données sur le canal Telegram.</li>
              <li>Partage ton lien Partenaire.</li>
              <li>Ton filleul s’inscrit avec ce lien et fait son premier dépôt.</li>
              <li>Une fois le dépôt validé, tu gagnes un pourcentage : 50 % pour le 1er filleul, puis 60 %, 70 %, 80 %, 90 %, et 100 % à partir du 6e.</li>
              <li>Ton gain arrive sur ton portefeuille Flash et il est retiré de la cagnotte.</li>
              <li>À la fin du compte à rebours, touche Retirer : tes gains vont sur ton solde En vérification.</li>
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
