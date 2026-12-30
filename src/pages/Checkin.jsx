import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { fetchCheckin, doCheckin, getToken } from '../api'
import { CURRENCY } from '../config'
import './Checkin.css'

const fmt = new Intl.NumberFormat('fr-FR')
const LABELS = ['00h – 12h', '12h – 00h']
const STATUS = { done: 'Encaissé ✓', missed: 'Manqué', open: 'Disponible', next: 'Bientôt' }
const two = (n) => String(n).padStart(2, '0')

export default function Checkin({ onUpdate, onClose }) {
  const [data, setData] = useState(null)
  const [left, setLeft] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [won, setWon] = useState(0)

  const apply = (r) => setData({ ...r, offset: r.now - Date.now() })
  const load = () => fetchCheckin(getToken()).then(apply).catch((e) => setError(e.message))

  useEffect(() => { load() }, [])
  useEffect(() => {
    if (!data) return
    let asked = false
    const tick = () => {
      const ms = data.nextAt - (Date.now() + data.offset)
      setLeft(Math.max(0, ms))
      if (ms <= 0 && !asked) { asked = true; setWon(0); load() }
    }
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [data])

  const claim = async () => {
    setBusy(true)
    setError('')
    try {
      const r = await doCheckin(getToken())
      apply(r)
      setWon(r.amount)
      onUpdate?.(r.user)
    } catch (e) {
      setError(e.message)
      load()
    } finally {
      setBusy(false)
    }
  }

  const current = data?.slots[data.slot]
  const open = current?.status === 'open'
  const s = Math.floor(left / 1000)
  const clock = `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`
  const progress = data ? 1 - left / 43200000 : 0

  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet checkin" role="dialog" aria-modal="true" aria-label="Pointage" onClick={(e) => e.stopPropagation()}>
        <h2 className="section-title">Pointage</h2>
        <p className="muted small">Pointe toutes les 12 heures et encaisse ton bonus.</p>
        <div className={`ck-ring${open ? ' is-open' : ''}`} style={{ '--p': `${progress * 360}deg` }}>
          <div>
            {!data ? <span>Chargement…</span> : open ? (
              <><span>À prendre</span><strong>{fmt.format(current.amount)}<small>{CURRENCY}</small></strong><span>expire dans {clock}</span></>
            ) : (
              <><span>Prochain pointage</span><strong>{clock}</strong><span>{won ? `+${fmt.format(won)} ${CURRENCY} ajoutés` : 'Déjà pointé'}</span></>
            )}
          </div>
        </div>
        <div className="ck-slots">
          {data?.slots.map((slot, i) => (
            <div key={i} className={`ck-slot is-${slot.status}`}>
              <span>{LABELS[i]}</span>
              <strong>{fmt.format(slot.amount)} {CURRENCY}</strong>
              <em>{STATUS[slot.status]}</em>
            </div>
          ))}
        </div>
        {error && <p className="ck-error">{error}</p>}
        <button type="button" className="ck-btn" disabled={!open || busy} onClick={claim}>
          {busy ? 'Pointage…' : open ? 'Pointer maintenant' : 'Reviens bientôt'}
        </button>
        <button type="button" className="btn-ghost" onClick={onClose}>Fermer</button>
      </div>
    </div>,
    document.body,
  )
}
