import { prepareWithdrawalPush } from '../push'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { createWithdrawal, fetchMyWithdrawals, fetchWithdrawalInfo, saveWithdrawalSetup, getToken } from '../api'
import { BitcoinIcon, CheckIcon, ClockIcon, CloseIcon, LockIcon, PhoneIcon } from '../components/icons'
import { CURRENCY } from '../config'
import { PublishProof } from './Vitrine' // TIKKO-VITRINE-V1

const fmt = new Intl.NumberFormat('fr-FR')
const money = (n) => `${fmt.format(n || 0)}${CURRENCY}`
const dateFr = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

const METHODS = [
  { id: 'wave', label: 'Wave', Icon: PhoneIcon },
  { id: 'mtn', label: 'MTN Money', Icon: PhoneIcon, disabled: true },
  { id: 'btc', label: 'Bitcoin', Icon: BitcoinIcon, disabled: true },
]
const STATUS = {
  pending: { label: 'En cours', Icon: ClockIcon, cls: 'is-pending' },
  approved: { label: 'Validé', Icon: CheckIcon, cls: 'is-ok' },
  rejected: { label: 'Refusé · remboursé', Icon: CloseIcon, cls: 'is-ko' },
}

export default function Withdraw({ me, onUpdate, onClose }) {
  const token = getToken()
  const [history, setHistory] = useState([])
  const [proof, setProof] = useState(null)
  const [minWithdrawal, setMinWithdrawal] = useState(1500)
  const [hasProduct, setHasProduct] = useState(false)
  const [hasDeposit, setHasDeposit] = useState(false) // TIKKO-WD-V1
  const [amount, setAmount] = useState('')
  const [done, setDone] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // TIKKO-WDPIN-V1 : numero de retrait (1 fois) + code PIN
  const [wdPhone, setWdPhone] = useState('')
  const [hasPin, setHasPin] = useState(false)
  const [canChangePhone, setCanChangePhone] = useState(false)
  const [phoneInput, setPhoneInput] = useState('')
  const [phoneMode, setPhoneMode] = useState('account') // 'account' | 'other'
  const [pinInput, setPinInput] = useState('')
  const [pinInput2, setPinInput2] = useState('')
  const [pin, setPin] = useState('')
  const [pinOpen, setPinOpen] = useState(false)
  const [feePct, setFeePct] = useState(18) // TIKKO-WDFEE-V1
  const [needsReferral, setNeedsReferral] = useState(false) // TIKKO-WDREF-V1
  const [requiredRef, setRequiredRef] = useState(1)
  const [pinError, setPinError] = useState('')
  const [setupBusy, setSetupBusy] = useState(false)
  const [setupError, setSetupError] = useState('')
  const [setupOk, setSetupOk] = useState('')

  const loadInfo = () =>
    fetchWithdrawalInfo(token).then((r) => {
      setMinWithdrawal(Number(r.min) || 1500)
      if (Number.isFinite(Number(r.feePct))) setFeePct(Number(r.feePct))
      setHasProduct(Boolean(r.hasProduct))
      setHasDeposit(Boolean(r.hasDeposit))
      setWdPhone(r.wdPhone || '')
      setHasPin(Boolean(r.hasPin))
      setNeedsReferral(Boolean(r.needsReferral))
      setRequiredRef(Number(r.requiredReferrals) || 1)
      setCanChangePhone(Boolean(r.canChangePhone))
    }).catch(() => {})

  useEffect(() => {
    loadInfo()
    fetchMyWithdrawals(token)
      .then((r) => setHistory(r.withdrawals || []))
      .catch(() => {})
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [token])

  const balance = me?.wdBalance ?? 0
  const value = Number(amount) || 0
  const eligible = hasDeposit && hasProduct
  const fee = Math.round((value * feePct) / 100)
  const net = value - fee
  const showSetup = eligible && (!hasPin || (canChangePhone && !wdPhone))
  const receivePhone = wdPhone || me?.contact

  const saveSetup = async () => {
    setSetupError(''); setSetupOk('')
    const digits = phoneInput.replace(/\D/g, '')
    const askPhone = canChangePhone && !wdPhone
    const useAccount = askPhone && phoneMode === 'account'
    const otherPhone = askPhone && phoneMode === 'other'
    if (otherPhone && (digits.length < 8 || digits.length > 15)) return setSetupError('Numéro de retrait invalide.')
    if (!hasPin) {
      if (!/^\d{4}$/.test(pinInput)) return setSetupError('Le code PIN doit contenir 4 chiffres.')
      if (pinInput !== pinInput2) return setSetupError('Les deux codes PIN ne sont pas identiques.')
    }
    setSetupBusy(true)
    try {
      await saveWithdrawalSetup(token, { phone: otherPhone ? digits : '', useAccount, pin: hasPin ? '' : pinInput })
      setSetupOk('Enregistré.')
      setPhoneInput(''); setPinInput(''); setPinInput2('')
      await loadInfo()
    } catch (err) {
      setSetupError(err.message)
    } finally {
      setSetupBusy(false)
    }
  }

  const send = async () => {
    setError('')
    if (!hasDeposit) return setError('Tu dois effectuer un d\u00e9p\u00f4t valid\u00e9 d\u2019au moins 2\u00a0000 FCFA avant de pouvoir retirer.')
    if (!hasProduct) return setError('Tu dois acheter au moins un produit avant de pouvoir effectuer un retrait.')
    if (value < minWithdrawal) return setError(`Le retrait minimum est de ${money(minWithdrawal)}.`)
    if (value > balance) return setError('Solde insuffisant.')
    if (!hasPin) return setError('Crée d’abord ton code PIN de retrait.')
    setPin(''); setPinError(''); setPinOpen(true)
  }

  const confirmSend = async () => {
    if (!/^\d{4}$/.test(pin)) return setPinError('Saisis ton code PIN à 4 chiffres.')
    setBusy(true); setPinError('')
    try {
      await prepareWithdrawalPush() // TIKKO-WEBPUSH-V1 : autorisation des notifications + appareil relie avant la creation
      const { user, withdrawal } = await createWithdrawal(token, value, pin)
      onUpdate?.(user)
      setHistory([withdrawal, ...history])
      setDone(withdrawal)
      setAmount('')
      setPin('')
      setPinOpen(false)
    } catch (err) {
      setPinError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return createPortal(
    <div className="pay-screen wd2">
      <header className="admin-top">
        <div className="admin-head">
          <h2 className="section-title">Retrait</h2>
          <button type="button" className="icon-btn" aria-label="Fermer" onClick={onClose}>
            <CloseIcon width={20} height={20} />
          </button>
        </div>
      </header>

      <div className="admin-body">
        {done ? (
          <div className="admin-empty">
            <span className="pay-status is-pending pay-status-lg">
              <ClockIcon width={32} height={32} />
            </span>
            <strong>Retrait en cours de traitement</strong>
            <p className="muted small">
              {money(done.net ?? done.amount)} seront envoyés par Wave au {done.phone} dès que le retrait sera validé (frais de {feePct}&nbsp;% déduits).
            </p>
            <button type="button" className="btn-primary" onClick={() => setDone(null)}>
              Voir mes retraits
            </button>
          </div>
        ) : (
          <>
            <div className="pay-summary">
              <div className="pay-total">
                <span>Solde retirable</span>
                <strong>{money(balance)}</strong>
              </div>
            </div>

            {!hasDeposit && <p className="admin-error" role="alert">{'Tu dois effectuer un d\u00e9p\u00f4t valid\u00e9 d\u2019au moins 2\u00a0000 FCFA avant de pouvoir retirer.'}</p>}
            {!hasProduct && (
              <p className="admin-error" role="alert">
                Tu dois acheter au moins un produit avant de pouvoir effectuer un retrait. Le bouton de demande reste désactivé jusqu’à ton premier achat.
              </p>
            )}

            <h3 className="admin-sub">Moyen de retrait</h3>
            <div className="pay-methods">
              {METHODS.map(({ id, label, Icon, disabled }) => (
                <button
                  type="button"
                  key={id}
                  disabled={disabled}
                  className={`pay-method${id === 'wave' ? ' is-active' : ''}`}
                >
                  <Icon width={22} height={22} />
                  <span>{label}</span>
                  {disabled && <em>Indisponible</em>}
                </button>
              ))}
            </div>

            <div className="pay-target">
              <span className="muted small">Numéro de réception Wave</span>
              <strong className="pay-locked">
                <LockIcon width={18} height={18} /> {receivePhone}
              </strong>
              <span className="muted small">
                {wdPhone
                  ? 'Ton numéro de retrait est enregistré, il ne peut plus être modifié.'
                  : canChangePhone && eligible
                    ? 'Par défaut, c’est le numéro de ton compte. Tu peux en enregistrer un autre une seule fois ci-dessous.'
                    : 'C’est le numéro de ton compte, il ne peut pas être modifié.'}
              </span>
            </div>

            {showSetup && (
              <div className="wd-setup">
                <h3 className="admin-sub">Sécuriser mon retrait</h3>
                {canChangePhone && !wdPhone && (
                  <>
                    <span className="muted small">Numéro qui recevra tes retraits</span>
                    <div className="wd-choice">
                      <button type="button" className={`wd-choice-btn${phoneMode === 'account' ? ' is-on' : ''}`} onClick={() => setPhoneMode('account')}>
                        <strong>Mon numéro d’inscription</strong>
                        <span>{me?.contact}</span>
                      </button>
                      <button type="button" className={`wd-choice-btn${phoneMode === 'other' ? ' is-on' : ''}`} onClick={() => setPhoneMode('other')}>
                        <strong>Un autre numéro</strong>
                        <span>Wave</span>
                      </button>
                    </div>
                    {phoneMode === 'other' && (
                      <input id="wd-phone" className="field" inputMode="tel" autoFocus placeholder="Numéro Wave" value={phoneInput} onChange={(e) => setPhoneInput(e.target.value.replace(/[^\d+ ]/g, ''))} />
                    )}
                  </>
                )}
                {!hasPin && (
                  <>
                    <label className="muted small" htmlFor="wd-pin">Code PIN de retrait (4 chiffres)</label>
                    <div className="wd-pin-row">
                      <input id="wd-pin" className="field wd-pin" type="password" inputMode="numeric" maxLength={4} autoComplete="new-password" placeholder="••••" value={pinInput} onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))} />
                      <input className="field wd-pin" type="password" inputMode="numeric" maxLength={4} autoComplete="new-password" placeholder="Confirmer" value={pinInput2} onChange={(e) => setPinInput2(e.target.value.replace(/\D/g, ''))} />
                    </div>
                  </>
                )}
                <p className="muted small">Attention : une fois enregistrés, le numéro de retrait et le code PIN ne pourront plus être modifiés. Le code PIN sera demandé à chaque retrait.</p>
                {setupError && <p className="admin-error">{setupError}</p>}
                {setupOk && <p className="small wd-ok"><CheckIcon width={16} height={16} /> {setupOk}</p>}
                <button type="button" className="btn-primary" onClick={saveSetup} disabled={setupBusy}>{setupBusy ? 'Enregistrement…' : 'Confirmer'}</button>
              </div>
            )}

            <h3 className="admin-sub">Montant à retirer</h3>
            <p className="muted small">Le retrait minimum est de {money(minWithdrawal)}. Tu peux retirer ce montant ou davantage.</p>
            <div className="fee-warning" role="note">
              <svg className="fee-ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l10 18H2L12 3z" /><path d="M12 10v5M12 18h.01" /></svg>
              <span>
                <strong>Frais de retrait : 18&nbsp;%.</strong> Des frais de retrait de 18&nbsp;% seront appliqu&eacute;s &agrave; chaque retrait.
              </span>
            </div>
<input className="wd2-amount" inputMode="numeric" placeholder="0" aria-label="Montant à retirer" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} />
            <div className="wd2-chips">
              {[['Min', minWithdrawal], ['Moitié', Math.floor(balance / 2)], ['Tout', balance]].map(([label, v]) => (
                <button type="button" key={label} onClick={() => setAmount(String(v))}>{label}</button>
              ))}
            </div>
            {needsReferral && (
              <div className="wd-lock-msg" role="alert">
                <LockIcon width={18} height={18} />
                <p>{requiredRef >= 2
                  ? 'Pour lancer ton 3e retrait, tu dois avoir parrain\u00e9 2 personnes qui ont chacune d\u00e9j\u00e0 effectu\u00e9 leur premier d\u00e9p\u00f4t et poss\u00e8dent une machine (produit). Tant que cette condition n\u2019est pas remplie, les retraits sont bloqu\u00e9s.'
                  : 'Pour lancer ton prochain retrait, tu dois avoir parrain\u00e9 au moins une personne qui a d\u00e9j\u00e0 effectu\u00e9 son premier d\u00e9p\u00f4t et poss\u00e8de une machine (produit). Tant que cette condition n\u2019est pas remplie, les retraits sont bloqu\u00e9s.'}</p>
              </div>
            )}
            {value > 0 && (
              <div className="wd-recap">
                <div><span>Montant retiré de ton solde</span><strong>{money(value)}</strong></div>
                <div><span>Frais de retrait ({feePct} %)</span><strong className="wd-recap-fee">- {money(fee)}</strong></div>
                <div className="wd-recap-net"><span>Tu recevras</span><strong>{money(net)}</strong></div>
              </div>
            )}
            {error && <p className="admin-error">{error}</p>}
            <button type="button" className="btn-primary" onClick={send} disabled={busy || !value || !hasProduct || !hasDeposit || !hasPin || needsReferral}>
              {busy ? 'Envoi…' : 'Lancer le retrait'}
            </button>

            {history.length > 0 && <h3 className="admin-sub">Mes retraits</h3>}
            <div className="admin-list">
              {history.map((w) => {
                const st = STATUS[w.status] || STATUS.pending
                return (
                  <div className="pay-history" key={w.id} style={{ flexWrap: 'wrap' }}>
                    <span className={`pay-status ${st.cls}`}>
                      <st.Icon width={18} height={18} />
                    </span>
                    <span className="row-text">
                      <strong>{money(w.net ?? w.amount)}</strong>
                      <span className="muted small">Wave · frais {feePct} % · {dateFr.format(new Date(w.created_at))}</span>
                    </span>
                    <span className={`pay-badge ${st.cls}`}>{st.label}</span>
                    {w.status === 'approved' && (
                      <button type="button" className="vt-publish" disabled={w.posted} onClick={() => setProof(w)}>
                        {w.posted ? 'Preuve publiée ✓' : 'Publier la preuve'}
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>
      {proof && (
        <PublishProof
          me={me}
          withdrawal={proof}
          onClose={() => setProof(null)}
          onDone={() => {
            setHistory((list) => list.map((w) => (w.id === proof.id ? { ...w, posted: true } : w)))
            setProof(null)
          }}
        />
      )}
      {pinOpen && createPortal(
        <div className="tg-overlay wd-pin-overlay is-on">
          <div className="tg-toast wd-pin-modal" role="dialog" aria-modal="true">
            <button type="button" className="tg-toast-x" onClick={() => setPinOpen(false)} aria-label="Fermer">
              <CloseIcon width={14} height={14} />
            </button>
            <span className="tg-toast-ico wd-pin-ico"><LockIcon width={24} height={24} /></span>
            <strong className="wd-pin-title">Code PIN de retrait</strong>
            <span className="wd-pin-net">Tu recevras {money(net)} <em>(frais de {feePct} % déduits)</em></span>
            <input
              className="field wd-pin"
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              autoComplete="off"
              placeholder="••••"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              onKeyDown={(e) => e.key === 'Enter' && confirmSend()}
            />
            {pinError && <span className="wd-pin-err">{pinError}</span>}
            <button type="button" className="tg-toast-btn wd-pin-btn" onClick={confirmSend} disabled={busy || pin.length !== 4}>
              {busy ? 'Envoi…' : 'Valider'}
            </button>
          </div>
        </div>,
        document.body,
      )}
    </div>,
    document.body,
  )
}
