import { useEffect, useState } from 'react'
import NotifBell from '../components/NotifBell'
import Recharge from './Recharge'
import Withdraw from './Withdraw'
import { ACCENTS } from '../accent'
import './Profile.css' // TIKKO-PROFIL-V2
import { changePassword, fetchEarnings, fetchTeam, saveAccent, setGender, fetchLevel, getToken, uploadAvatar } from '../api'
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

  // TIKKO-GENRE-V1
  const [choice, setChoice] = useState('')
  const [genderBusy, setGenderBusy] = useState(false)
  const [genderError, setGenderError] = useState('')
  const saveGender = async () => {
    setGenderBusy(true)
    setGenderError('')
    try {
      const r = await setGender(getToken(), choice)
      onUpdate(r.user)
    } catch (err) {
      setGenderError(err.message)
    }
    setGenderBusy(false)
  }

  // TIKKO-PROFIL-V2
  const [sheet, setSheet] = useState(null)
  const [friends, setFriends] = useState(null)
  const [members, setMembers] = useState([]) // TIKKO-EQUIPE-PHOTOS
  const [level, setLevel] = useState(null) // TIKKO-LEVEL-V1
  useEffect(() => { fetchLevel(getToken()).then((r) => setLevel(r.level)).catch(() => {}) }, [])
  const NEXT = ['Recharge et achète une machine', 'Parraine une personne', 'Ton filleul doit faire un dépôt', 'D’autres niveaux arrivent']
  useEffect(() => {
    fetchTeam(getToken())
      .then((r) => {
        setFriends((r.levels || []).reduce((n, l) => n + Number(l.count || 0), 0))
        setMembers([...(r.members || [])].sort((a, b) => Boolean(b.avatar) - Boolean(a.avatar)).slice(0, 3))
      })
      .catch(() => {})
  }, [])
  const today = new Date()
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today)
    d.setDate(today.getDate() - ((today.getDay() + 6) % 7) + i)
    return d
  })
  const [palette, setPalette] = useState(false)
  const pickAccent = (accent) => { // TIKKO-ACCENT-V2
    setPalette(false)
    onUpdate?.({ ...me, accent })
    saveAccent(getToken(), accent).catch(() => setPhotoMsg('Couleur non enregistrée. Réessaie.'))
  }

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
    <main className="page profile pf pf2">
      {showSupport && <SupportChat onClose={() => setShowSupport(false)} />}
      {sheet === 'recharge' && <Recharge onClose={() => setSheet(null)} />}
      {sheet === 'withdraw' && <Withdraw me={me} onUpdate={onUpdate} onClose={() => setSheet(null)} />}

      <header className="pf2-top">
        <div className="pf2-palette">
          <button type="button" className="icon-btn pf2-theme" aria-label="Changer de couleur" onClick={() => setPalette((o) => !o)} aria-expanded={palette} disabled={!me}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.6-1.4.2-2.8 1.8-2.8H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10Z" /><path d="M7.5 11h.01M10 7.500h.01M15 7.500h.01" strokeWidth="3" strokeLinecap="round" /></svg>
        </button>
          <div className={`pf2-drop${palette ? ' is-open' : ''}`}>
            {[['green', 'Vert'], ['pink', 'Rose'], ['violet', 'Violet'], ['orange', 'Orange']].map(([id, label], i) => (
              <button type="button" key={id} aria-label={label} className={(me?.accent || 'green') === id ? 'is-on' : ''}
                style={{ '--c': ACCENTS[id], '--i': i }} onClick={() => pickAccent(id)} />
            ))}
          </div>
        </div>
        <NotifBell onAction={(x) => setSheet(x === 'withdrawals' ? 'withdraw' : 'recharge')} />
        <div className="pf2-solde">
          <strong>{fmt.format(me?.balance ?? 0)}{CURRENCY}</strong>
          <button type="button" aria-label="Recharger" onClick={() => setSheet('recharge')}>+</button>
        </div>
      </header>

      <section className="pf-hero">
        <label className={`pf2-avatar${photoBusy ? ' is-busy' : ''}`} aria-label="Changer la photo de profil">
          {me?.avatar ? <img src={me.avatar} alt="" /> : <span>{initials(me?.name)}</span>}
          <input type="file" accept="image/*" hidden onChange={pickPhoto} disabled={photoBusy} />
        </label>
        {photoMsg && <p className="form-msg">{photoMsg}</p>}
        <strong className="pf-name">{me?.name ?? '…'}</strong>
        <span className="muted small">{me?.contact ?? ''}</span>

        <div className="pf2-stats">
          <div><strong>{friends ?? '—'}</strong><span>Filleuls</span></div>
          <div><strong>{level ?? '—'}</strong><span>Niveau</span></div>
        </div>

        <div className="pf2-week">
          {week.map((d) => (
            <div key={d.getDate()} className={d.toDateString() === today.toDateString() ? 'is-today' : ''}>
              <i />
              <span>{d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')}</span>
              <strong>{d.getDate()}</strong>
            </div>
          ))}
        </div>

        <div className="pf2-cards">
          <div className="pf2-card pf2-friends">
            <div className="pf2-dots">
              {[0, 1, 2].map((i) => members[i]?.avatar
                ? <img key={i} src={members[i].avatar} alt="" />
                : <i key={i}>{members[i]?.name?.[0]?.toUpperCase()}</i>)}
            </div>
            <strong>Équipe</strong>
            <em>{friends ?? '—'} filleul{friends > 1 ? 's' : ''}</em>
          </div>
          <div className="pf2-card pf2-keep">
            <strong>Continue comme ça !</strong>
            <span>{level ? `Niveau ${level} · ${NEXT[level - 1]}` : '…'}</span>
            <b aria-hidden="true">🏆</b>
          </div>
          <div className="pf2-card pf2-tasks">
            <b aria-hidden="true">★</b>
            <div><strong>Nouvelles tâches</strong><span>Bientôt disponible</span></div>
          </div>
        </div>

        <div className="pf2-actions">
          <button type="button" className="pf2-card" onClick={openEarnings} aria-expanded={showEarnings}>
            <CalendarIcon width={20} height={20} /><strong>Historique des gains</strong>
          </button>
          <button type="button" className="pf2-card" onClick={() => setShowSupport(true)}>
            <ChatIcon width={20} height={20} /><strong>Assistance</strong>
          </button>
        </div>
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
                  <strong>{item.kind === 'referral' ? 'Parrainage' : item.kind === 'gift' ? 'Cadeau' : item.kind === 'checkin' ? 'Pointage' : item.kind === 'transfer' ? 'Transfert' : 'Revenu quotidien'}</strong>
                  <span className="muted small">{item.description} · {new Date(item.created_at).toLocaleString('fr-FR')}</span>
                  <span className="muted small">Solde</span>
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
        {me && (
          <li className="pf-row pf-gender">
            <UserIcon width={20} height={20} />
            <span className="pf-row-label">Genre</span>
            {me.gender ? (
              <>
                <strong className="pf-row-value">{me.gender === 'F' ? 'Féminin' : 'Masculin'}</strong>
                <LockIcon className="pf-lock" width={14} height={14} />
              </>
            ) : (
              <div className="pf-gender-pick">
                {[['M', '♂ Masculin'], ['F', '♀ Féminin']].map(([id, label]) => (
                  <button type="button" key={id} className={choice === id ? 'is-on' : ''} onClick={() => setChoice(id)}>{label}</button>
                ))}
                {choice && (
                  <>
                    <p>Ce choix est définitif.</p>
                    <button type="button" className="pf-gender-ok" disabled={genderBusy} onClick={saveGender}>
                      {genderBusy ? 'Enregistrement…' : 'Confirmer'}
                    </button>
                  </>
                )}
                {genderError && <p role="alert">{genderError}</p>}
              </div>
            )}
          </li>
        )}
      </ul>

      <h2 className="pf-label" id="pf2-security">Sécurité</h2>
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
