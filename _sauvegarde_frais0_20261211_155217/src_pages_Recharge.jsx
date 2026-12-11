import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { createDeposit, fetchDepositInfo, fetchMyDeposits, getToken } from '../api'
import { compressImage } from '../components/AdminPanel'
import { BitcoinIcon, CheckIcon, ClockIcon, CloseIcon, CopyIcon, PhoneIcon, UploadIcon } from '../components/icons'
import { CURRENCY, WAVE_PAY_LINK } from '../config'

const fmt = new Intl.NumberFormat('fr-FR')
const money = (n) => `${fmt.format(n || 0)}${CURRENCY}`
const dateFr = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

const METHODS = [
  { id: 'wave', label: 'Wave', Icon: PhoneIcon },
  { id: 'mtn', label: 'MTN Money', Icon: PhoneIcon, disabled: true },
  { id: 'btc', label: 'Bitcoin', Icon: BitcoinIcon },
]
const STATUS = {
  pending: { label: 'En cours de traitement', Icon: ClockIcon, cls: 'is-pending' },
  approved: { label: 'Validé', Icon: CheckIcon, cls: 'is-ok' },
  rejected: { label: 'Refusé', Icon: CloseIcon, cls: 'is-ko' },
}

export default function Recharge({ onClose }) {
  const token = getToken()
  const [info, setInfo] = useState(null)
  const [history, setHistory] = useState([])
  const [step, setStep] = useState('amount')
  const [method, setMethod] = useState('wave')
  const [amount, setAmount] = useState('')
  const [proof, setProof] = useState('')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetchDepositInfo().then(setInfo).catch((e) => setError(e.message))
    fetchMyDeposits(token)
      .then((r) => setHistory(r.deposits || []))
      .catch(() => {})
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [token])

  const min = info?.min ?? 2000
  const value = Number(amount) || 0
  const fee = Math.ceil((value * (info?.fees?.[method] ?? 0)) / 100)
  const total = value + fee
  const adminWave = String(info?.waveNumber || '').trim()
  const waveBase = /^https:\/\/([a-z0-9-]+\.)*wave\.com\//i.test(adminWave) ? adminWave : WAVE_PAY_LINK
  const target = method === 'wave' ? waveBase : info?.btcAddress
  const waveUrl = (() => {
    try {
      const u = new URL(waveBase)
      u.searchParams.set('amount', String(total))
      return u.toString()
    } catch {
      return waveBase
    }
  })()

  const next = () => {
    setError('')
    if (value < min) return setError(`Le montant minimum est de ${money(min)}.`)
    if (!target) return setError('Ce moyen de paiement n’est pas encore configuré.')
    setStep('pay')
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(target)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      /* copie impossible */
    }
  }

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      setProof(await compressImage(file, 1200))
    } catch (err) {
      setError(err.message)
    }
  }

  const send = async () => {
    setBusy(true)
    setError('')
    try {
      const { deposit } = await createDeposit(token, { method, amount: value, proof })
      setHistory([deposit, ...history])
      setStep('done')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return createPortal(
    <div className="pay-screen">
      <header className="admin-top">
        <div className="admin-head">
          <h2 className="section-title">Recharger</h2>
          <button type="button" className="icon-btn" aria-label="Fermer" onClick={onClose}>
            <CloseIcon width={20} height={20} />
          </button>
        </div>
      </header>

      <div className="admin-body">
        {step === 'amount' && (
          <>
            <h3 className="admin-sub">Moyen de paiement</h3>
            <div className="pay-methods">
              {METHODS.map(({ id, label, Icon, disabled }) => (
                <button
                  type="button"
                  key={id}
                  disabled={disabled}
                  className={`pay-method${method === id ? ' is-active' : ''}`}
                  onClick={() => setMethod(id)}
                >
                  <Icon width={22} height={22} />
                  <span>{label}</span>
                  {disabled && <em>Indisponible</em>}
                </button>
              ))}
            </div>

            <h3 className="admin-sub">Montant à recharger</h3>
            <input
              className="field"
              inputMode="numeric"
              placeholder={`Minimum ${money(min)}`}
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
            />
            {error && <p className="admin-error">{error}</p>}
            <button type="button" className="btn-primary" onClick={next} disabled={!info}>
              Continuer
            </button>

            {history.length > 0 && <h3 className="admin-sub">Mes recharges</h3>}
            <div className="admin-list">
              {history.map((d) => {
                const st = STATUS[d.status] || STATUS.pending
                return (
                  <div className="pay-history" key={d.id}>
                    <span className={`pay-status ${st.cls}`}>
                      <st.Icon width={18} height={18} />
                    </span>
                    <span className="row-text">
                      <strong>{money(d.amount)}</strong>
                      <span className="muted small">
                        {d.method === 'btc' ? 'Bitcoin' : 'Wave'} · {dateFr.format(new Date(d.created_at))}
                      </span>
                    </span>
                    <span className={`pay-badge ${st.cls}`}>{st.label}</span>
                  </div>
                )
              })}
            </div>
          </>
        )}

        {step === 'pay' && (
          <>
            <div className="pay-summary">
              <div>
                <span className="muted small">Montant</span>
                <strong>{money(value)}</strong>
              </div>
              {fee > 0 && (
                <div>
                  <span className="muted small">Frais ({info.fees[method]} %)</span>
                  <strong>{money(fee)}</strong>
                </div>
              )}
              <div className="pay-total">
                <span>À envoyer</span>
                <strong>{money(total)}</strong>
              </div>
            </div>

            {method === 'wave' ? (
              <>
                <p className="muted small">
                  Clique sur le bouton ci-dessous : tu seras redirig&eacute; vers Wave avec le montant d&eacute;j&agrave; rempli ({money(total)}). Apr&egrave;s le paiement, reviens ici et envoie la capture.
                </p>
                <a
                  className="btn-primary"
                  href={waveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}
                >
                  Payer {money(total)} avec Wave
                </a>
              </>
            ) : (
              <>
                <p className="muted small">
                  Envoie l&rsquo;&eacute;quivalent de {money(total)} en Bitcoin &agrave; l&rsquo;adresse ci-dessous, puis envoie la capture de la transaction.
                </p>
                <div className="pay-target">
                  <span className="muted small">Adresse Bitcoin</span>
                  <strong>{target}</strong>
                  <button type="button" className="btn-primary btn-ghost" onClick={copy}>
                    <CopyIcon width={18} height={18} /> {copied ? 'Copi&eacute;' : 'Copier'}
                  </button>
                </div>
              </>
            )}

            <label className="admin-photo">
              {proof ? <img src={proof} alt="" /> : <UploadIcon width={30} height={30} />}
              <span className="muted small">{proof ? 'Changer la capture' : 'Ajouter la capture du dépôt'}</span>
              <input type="file" accept="image/*" hidden onChange={pick} />
            </label>

            {error && <p className="admin-error">{error}</p>}
            <button type="button" className="btn-primary" onClick={send} disabled={busy || !proof}>
              {busy ? 'Envoi…' : 'Valider le dépôt'}
            </button>
            <button type="button" className="btn-primary btn-ghost" onClick={() => setStep('amount')}>
              Retour
            </button>
          </>
        )}

        {step === 'done' && (
          <div className="admin-empty">
            <span className="pay-status is-pending pay-status-lg">
              <ClockIcon width={32} height={32} />
            </span>
            <strong>Dépôt en cours de traitement</strong>
            <p className="muted small">
              Ta recharge de {money(value)} sera ajoutée à ton solde dès qu’elle sera validée.
            </p>
            <button type="button" className="btn-primary" onClick={onClose}>
              Retour à l’accueil
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
