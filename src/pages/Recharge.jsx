import TopBar from '../components/TopBar' // TIKKO-TOPBAR-V1
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { createDeposit, fetchDepositInfo, fetchMyDeposits, getToken } from '../api'
import { compressImage } from '../components/AdminPanel'
import { BitcoinIcon, CheckIcon, ClockIcon, CloseIcon, CopyIcon, PhoneIcon, UploadIcon } from '../components/icons'
import { CURRENCY, WAVE_PAY_LINK } from '../config'
import './Recharge.css' // TIKKO-RECHARGE-V3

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

  const min = info?.min ?? 3000
  const value = Number(amount) || 0
  const fee = 0 // frais de depot supprimes
  const total = value + fee
  const adminWave = String(info?.waveNumber || '').trim()
  const waveBase = /^https:\/\/([a-z0-9-]+\.)*wave\.com\//i.test(adminWave) ? adminWave : WAVE_PAY_LINK
  const byNumber = method === 'wave' && info?.mode === 'number' // TIKKO-DEPOTNUM-V1
  const target = byNumber ? info?.depositNumber : method === 'wave' ? waveBase : info?.btcAddress
  const waveUrl = (() => {
    try {
      const u = new URL(waveBase)
      u.searchParams.set('amount', String(total))
      return u.toString()
    } catch {
      return waveBase
    }
  })()

  const press = (k) => {
    setError('')
    setAmount((a) => (k === '⌫' ? a.slice(0, -1) : (a + k).replace(/^0+/, '').slice(0, 7)))
  }
  useEffect(() => {
    if (step !== 'amount') return undefined
    const key = (e) => {
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') press('⌫')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [step])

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
    <div className="rc">
      <TopBar title="Recharger" onBack={step === 'pay' ? () => setStep('amount') : onClose}>
        <span className="rc-dots">{['amount', 'pay', 'done'].map((x) => <i key={x} className={x === step ? 'on' : ''} />)}</span>
      </TopBar>

      <div className="rc-body" key={step}>
        {step === 'amount' && (
          <>
            <div className="rc-screen">
              <span>Montant à recharger</span>
              <strong>{fmt.format(value)}<small>{CURRENCY}</small></strong>
              <em>Minimum {money(min)}</em>
            </div>
            <div className="rc-quick">
              {[1, 2, 5, 10].map((n) => (
                <button type="button" key={n} className={value === min * n ? 'on' : ''} onClick={() => { setError(''); setAmount(String(min * n)) }}>{fmt.format(min * n)}</button>
              ))}
            </div>
            <div className="rc-keys">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'].map((k) => (
                <button type="button" key={k} aria-label={k === '⌫' ? 'Effacer' : k} onClick={() => press(k)}>{k}</button>
              ))}
            </div>
            <div className="rc-methods">
              {METHODS.map(({ id, label, Icon, disabled }) => (
                <button type="button" key={id} disabled={disabled} aria-pressed={method === id} className={method === id ? 'on' : ''} onClick={() => setMethod(id)}>
                  <Icon width={20} height={20} />
                  <span>{label}</span>
                  {disabled && <em>Bientôt</em>}
                </button>
              ))}
            </div>
            {error && <p className="rc-error" role="alert">{error}</p>}
            <button type="button" className="rc-go" onClick={next} disabled={!info}>Continuer<b>→</b></button>

            {history.length > 0 && <h3>Mes recharges</h3>}
            {history.map((d) => {
              const st = STATUS[d.status] || STATUS.pending
              return (
                <div className={`rc-row ${st.cls}`} key={d.id}>
                  <i><st.Icon width={16} height={16} /></i>
                  <p>
                    <strong>{money(d.amount)}</strong>
                    <span>{d.method === 'btc' ? 'Bitcoin' : 'Wave'} · {dateFr.format(new Date(d.created_at))}</span>
                  </p>
                  <em>{st.label}</em>
                </div>
              )
            })}
          </>
        )}

        {step === 'pay' && (
          <>
            <div className="rc-ticket">
              <span>À envoyer</span>
              <strong>{money(total)}</strong>
            </div>
            <section className="rc-step">
              <b>1</b>
              <div>
                {byNumber ? (
                  <>
                    <p>Envoie {money(total)} par Wave à ce numéro, puis fais une capture du dépôt.</p>
                    <code style={{ fontSize: 24, textAlign: 'center' }}>{target}</code>
                    <button type="button" className="rc-go" onClick={copy}>{copied ? 'Copié' : 'Copier le numéro'}<b><CopyIcon width={16} height={16} /></b></button>
                  </>
                ) : method === 'wave' ? (
                  <>
                    <p>Paie sur Wave, le montant est déjà rempli. Reviens ensuite ici.</p>
                    <a className="rc-go" href={waveUrl} target="_blank" rel="noopener noreferrer">Ouvrir Wave<b>↗</b></a>
                  </>
                ) : (
                  <>
                    <p>Envoie l’équivalent de {money(total)} en Bitcoin à cette adresse.</p>
                    <code>{target}</code>
                    <button type="button" className="rc-go" onClick={copy}>{copied ? 'Copié' : 'Copier l’adresse'}<b><CopyIcon width={16} height={16} /></b></button>
                  </>
                )}
              </div>
            </section>
            <section className="rc-step">
              <b>2</b>
              <label className="rc-drop">
                {proof ? <img src={proof} alt="" /> : <UploadIcon width={28} height={28} />}
                <span>{proof ? 'Changer la capture' : 'Ajouter la capture du dépôt'}</span>
                <input type="file" accept="image/*" hidden onChange={pick} />
              </label>
            </section>
            {error && <p className="rc-error" role="alert">{error}</p>}
            <button type="button" className="rc-go" onClick={send} disabled={busy || !proof}>{busy ? 'Envoi…' : 'Valider le dépôt'}<b>✓</b></button>
          </>
        )}

        {step === 'done' && (
          <div className="rc-done">
            <i><ClockIcon width={44} height={44} /></i>
            <strong>Dépôt en cours de traitement</strong>
            <p>Ta recharge de {money(value)} sera ajoutée à ton solde dès qu’elle sera validée.</p>
            <button type="button" className="rc-go" onClick={onClose}>Retour à l’accueil<b>→</b></button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
