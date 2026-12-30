import { useEffect, useState } from 'react'
import { adminCheckin } from '../api'
import { CURRENCY } from '../config'

// TIKKO-POINTAGE-V1 : montants par defaut et planification par date
export default function AdminCheckin({ code }) {
  const [data, setData] = useState(null)
  const [def, setDef] = useState({ first: 10, second: 15 })
  const [plan, setPlan] = useState({ day: '', first: 10, second: 15 })
  const [msg, setMsg] = useState('')

  const send = async (body, ok = '') => {
    try {
      const r = await adminCheckin(code, body)
      setData(r)
      setDef({ first: r.defaults.first, second: r.defaults.second })
      setMsg(ok)
    } catch (e) {
      setMsg(e.message)
    }
  }
  useEffect(() => { send({}) }, [])

  const amounts = (value, set) => (
    <div style={{ display: 'flex', gap: 8 }}>
      {[['first', '00h – 12h'], ['second', '12h – 00h']].map(([k, label]) => (
        <label key={k} style={{ flex: 1 }}>
          <span className="muted small">{label} ({CURRENCY})</span>
          <input className="field" type="number" min="1" value={value[k]} onChange={(e) => set({ ...value, [k]: e.target.value })} />
        </label>
      ))}
    </div>
  )
  const box = { display: 'flex', flexDirection: 'column', gap: 10, padding: 14, marginBottom: 12, borderRadius: 18, background: '#1a1a1b' }

  return (
    <div>
      <div style={box}>
        <strong>Tous les jours (par défaut)</strong>
        {amounts(def, setDef)}
        <button type="button" className="btn-ghost" onClick={() => send({ save: { day: 'default', ...def } }, 'Montants enregistrés.')}>Enregistrer</button>
      </div>
      <div style={box}>
        <strong>Planifier une journée</strong>
        <input className="field" type="date" min={new Date().toISOString().slice(0, 10)} value={plan.day} onChange={(e) => setPlan({ ...plan, day: e.target.value })} />
        {amounts(plan, setPlan)}
        <button type="button" className="btn-ghost" disabled={!plan.day} onClick={() => send({ save: plan }, 'Journée planifiée.')}>Planifier</button>
      </div>
      {msg && <p className="muted small">{msg}</p>}
      {data?.plans.map((p) => (
        <div key={p.day} style={{ ...box, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>{p.day.split('-').reverse().join('/')} : {p.first} puis {p.second} {CURRENCY}</span>
          <button type="button" className="btn-ghost" onClick={() => send({ remove: p.day }, 'Planification supprimée.')}>Supprimer</button>
        </div>
      ))}
    </div>
  )
}
