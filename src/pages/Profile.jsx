import { useState } from 'react'
import VipBadge from '../components/VipBadge'
import { changePassword, fetchEarnings, getToken, uploadAvatar } from '../api'
import { compressImage } from '../components/AdminPanel'
import SupportChat from '../components/SupportChat' // TIKKO-SUPPORT-V1
import { ChatIcon } from '../components/icons'
import {
  CalendarIcon,
  CameraIcon,
  ChevronIcon,
  KeyIcon,
  LockIcon,
  LogoutIcon,
  PhoneIcon,
  UserIcon,
  WalletIcon,
} from '../components/icons'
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
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoMsg, setPhotoMsg] = useState(null)

  const [openPass, setOpenPass] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [passMsg, setPassMsg] = useState(null)
  const [passBusy, setPassBusy] = useState(false)
  const [showEarnings, setShowEarnings] = useState(false)
  const [showSupport, setShowSupport] = useState(false)
  const [earnings, setEarnings] = useState([])
  const [earningsBusy, setEarningsBusy] = useState(false)
  const [earningsError, setEarningsError] = useState('')

  const member = since(me?.createdAt)

  const pickPhoto = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPhotoBusy(true)
    setPhotoMsg(null)
    try {
      const image = await compressImage(file, 320)
      const r = await uploadAvatar(getToken(), image)
      onUpdate(r.user)
    } catch (err) {
      setPhotoMsg(err.message)
    }
    setPhotoBusy(false)
  }

  const savePassword = async (e) => {
    e.preventDefault()
    if (passBusy) return
    if (!current || !next) return setPassMsg({ ok: false, text: 'Remplis tous les champs.' })
    if (next.length < 8) return setPassMsg({ ok: false, text: 'Le nouveau mot de passe doit avoir 8 caractères minimum.' })
    if (next !== confirm) return setPassMsg({ ok: false, text: 'La confirmation ne correspond pas.' })
    setPassBusy(true)
    setPassMsg(null)
    try {
      await changePassword(getToken(), { current, next })
      setCurrent('')
      setNext('')
      setConfirm('')
      setPassMsg({ ok: true, text: 'Mot de passe modifié.' })
    } catch (err) {
      setPassMsg({ ok: false, text: err.message })
    }
    setPassBusy(false)
  }

  const openEarnings = async () => {
    setShowEarnings((v) => !v)
    if (showEarnings || earnings.length || earningsBusy) return
    setEarningsBusy(true)
    setEarningsError('')
    try {
      const result = await fetchEarnings(getToken())
      setEarnings(result.earnings || [])
    } catch (err) {
      setEarningsError(err.message || 'Impossible de charger les gains.')
    } finally {
      setEarningsBusy(false)
    }
  }

  const infos = [
    { Icon: UserIcon, label: 'Nom', value: me?.name ?? '…', locked: true },
    { Icon: PhoneIcon, label: 'Téléphone', value: me?.contact ?? '—', locked: true },
    member && { Icon: CalendarIcon, label: 'Membre depuis', value: member },
  ].filter(Boolean)

  return (
    <main className="page profile pf">
      {showSupport && <SupportChat onClose={() => setShowSupport(false)} />}
      {/* En-tête : photo + nom + solde */}
      <section className="pf-hero">
        <label className={`pf-avatar${photoBusy ? ' is-busy' : ''}`} aria-label="Changer la photo de profil">
          <span className="pf-ring" />
          <span className="pf-photo">
            {me?.avatar ? <img src={me.avatar} alt="" /> : <span className="pf-initials">{initials(me?.name)}</span>}
          </span>
          <span className="pf-cam">
            <CameraIcon width={16} height={16} />
          </span>
          <input type="file" accept="image/*" hidden onChange={pickPhoto} disabled={photoBusy} />
        </label>
        {photoMsg && <p className="form-msg">{photoMsg}</p>}
        <strong className="pf-name">{me?.name ?? '…'}{me?.badge && <VipBadge />}</strong>
        <span className="muted small">{me?.contact ?? ''}</span>

        <div className="pf-account-actions">
          <div className="pf-balance">
            <WalletIcon width={18} height={18} />
            <span className="muted small">Total</span>
            <strong>{fmt.format(me?.balance ?? 0)}{CURRENCY}</strong>
          </div>
          <button type="button" className="pf-balance pf-history-button" onClick={openEarnings} aria-expanded={showEarnings} aria-label="Historique des gains">
            <CalendarIcon width={18} height={18} />
            <span className="muted small">Historique</span>
            <strong>Gains</strong>
          </button>
          <button type="button" className="pf-balance pf-history-button" onClick={() => setShowSupport(true)}>
            <ChatIcon width={18} height={18} />
            <span className="muted small">Aide</span>
            <strong>Assistance</strong>
          </button>
        </div>
        <p className="pf-wd-line">Solde retirable : <strong>{fmt.format(me?.wdBalance ?? 0)}{CURRENCY}</strong></p>
        {showEarnings && (
          <section className="pf-earnings">
            <div className="pf-earnings-heading">
              <strong>Historique des gains</strong>
              <span className="muted small">100 dernières opérations</span>
            </div>
            {earningsBusy && <p className="muted small">Chargement…</p>}
            {earningsError && <p className="form-msg">{earningsError}</p>}
            {!earningsBusy && !earningsError && earnings.length === 0 && (
              <p className="muted small">Aucun gain enregistré pour le moment.</p>
            )}
            {earnings.map((item) => (
              <div className="pf-earning-row" key={item.id}>
                <div className="pf-earning-info">
                  <strong>{item.kind === 'referral' ? 'Parrainage' : item.kind === 'gift' ? 'Cadeau' : item.kind === 'transfer' ? 'Transfert' : 'Revenu quotidien'}</strong>
                  <span className="muted small">{item.description} · {new Date(item.created_at).toLocaleString('fr-FR')}</span>
                  <span className="muted small">{item.balance_type === 'withdrawable' ? 'Solde retirable' : 'Solde total'}</span>
                </div>
                <strong className="pf-earning-amount">+{fmt.format(item.amount)} {CURRENCY}</strong>
              </div>
            ))}
          </section>
        )}
      </section>

      {/* Informations : une seule liste continue */}
      <h2 className="pf-label">Informations</h2>
      <ul className="pf-list">
        {infos.map(({ Icon, label, value, locked }, i) => (
          <li className="pf-row" key={label} style={{ '--i': i }}>
            <Icon width={20} height={20} />
            <span className="pf-row-label">{label}</span>
            <strong className="pf-row-value">{value}</strong>
            {locked && <LockIcon className="pf-lock" width={14} height={14} />}
          </li>
        ))}
      </ul>

      <h2 className="pf-label">Sécurité</h2>
      <ul className="pf-list">
        <li className="pf-row-wrap" style={{ '--i': 3 }}>
          <button type="button" className="pf-row pf-row-btn" onClick={() => setOpenPass((v) => !v)}>
            <KeyIcon width={20} height={20} />
            <span className="pf-row-label">Changer le mot de passe</span>
            <ChevronIcon className={`pf-chevron${openPass ? ' is-open' : ''}`} width={18} height={18} />
          </button>
          <div className={`pf-collapse${openPass ? ' is-open' : ''}`}>
            <form className="pf-pass" onSubmit={savePassword}>
              <input
                className="field"
                type="password"
                autoComplete="current-password"
                placeholder="Mot de passe actuel"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
              />
              <input
                className="field"
                type="password"
                autoComplete="new-password"
                placeholder="Nouveau mot de passe (8 caractères min.)"
                value={next}
                onChange={(e) => setNext(e.target.value)}
              />
              <input
                className="field"
                type="password"
                autoComplete="new-password"
                placeholder="Confirmer le nouveau mot de passe"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              <button type="submit" className="btn-primary" disabled={passBusy}>
                {passBusy ? 'Modification…' : 'Valider'}
              </button>
              {passMsg && (
                <p className={`form-msg${passMsg.ok ? ' is-ok' : ''}`} role="alert">
                  {passMsg.text}
                </p>
              )}
            </form>
          </div>
        </li>
        <li style={{ '--i': 4 }} className="pf-row-wrap">
          <button type="button" className="pf-row pf-row-btn pf-logout" onClick={onLogout}>
            <LogoutIcon width={20} height={20} />
            <span className="pf-row-label">Se déconnecter</span>
          </button>
        </li>
      </ul>
    </main>
  )
}
