import { useEffect, useState } from 'react'
import { adminGiftNotif, adminGiftNotify } from '../api'

export default function GiftSender({ code, compress, onGifts }) {
  const [image, setImage] = useState('')
  const [newImage, setNewImage] = useState(undefined) // undefined = photo inchangee
  const [amount, setAmount] = useState('')
  const [maxUses, setMaxUses] = useState('')
  const [delay, setDelay] = useState('')
  const [unit, setUnit] = useState('min')
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    adminGiftNotif(code)
      .then((r) => { setImage(r.image || ''); setAmount(String(r.amount || '')); setMaxUses(String(r.maxUses || '')) })
      .catch((e) => setError(e.message))
  }, [code])

  const send = async (e) => {
    e.preventDefault()
    setError('')
    setOk('')
    setBusy(true)
    try {
      const minutes = Math.round(Number(delay) * (unit === 'h' ? 60 : 1)) || 0
      const r = await adminGiftNotify(code, { amount: Number(amount), maxUses: Number(maxUses), delay_minutes: minutes, image: newImage })
      setNewImage(undefined)
      setDelay('')
      onGifts(r.gifts)
      setOk(`Code ${r.code} ${minutes > 0 ? 'programmé' : 'envoyé à tout le monde'}.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <h3 className="admin-sub">Code cadeau du jour (cadeau + notification)</h3>
      <form className="admin-form" onSubmit={send}>
        <label className="btn-ghost notif-pick">
          {image ? 'Changer la photo' : 'Choisir la photo'}
          <input type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try { const data = await compress(f, 900); setImage(data); setNewImage(data) } catch (err) { setError(err.message) }
          }} />
        </label>
        {image && <div className="notif-preview"><img src={image} alt="" /></div>}
        <input className="field" inputMode="numeric" placeholder="Montant du cadeau" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} />
        <input className="field" inputMode="numeric" placeholder="Nombre de personnes" value={maxUses} onChange={(e) => setMaxUses(e.target.value.replace(/\D/g, ''))} />
        <div className="notif-delay">
          <span className="muted small">Envoyer dans (vide = maintenant)</span>
          <input className="field" type="number" min="0" value={delay} onChange={(e) => setDelay(e.target.value)} />
          <select className="field" value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="min">minutes</option>
            <option value="h">heures</option>
          </select>
        </div>
        {error && <p className="admin-error">{error}</p>}
        {ok && <p className="small">{ok}</p>}
        <button className="btn-primary" disabled={busy || !Number(amount) || !Number(maxUses)}>
          {busy ? 'Envoi…' : Number(delay) > 0 ? '🎁 Programmer le cadeau' : '🎁 Envoyer le cadeau'}
        </button>
      </form>
    </>
  )
}
