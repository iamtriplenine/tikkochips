import { useEffect, useState } from 'react'
import { adminPartner } from '../api'

// TIKKO-PARTENAIRE-V1 : taux de parrainage propres a ce compte
export default function AdminPartner({ code, id }) {
  const [data, setData] = useState(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    adminPartner(code, id).then(setData).catch((e) => setMsg(e.message))
  }, [code, id])

  const save = async (active) => {
    setBusy(true)
    try {
      setData(await adminPartner(code, id, { active, rates: data.rates }))
      setMsg(active ? 'Compte partenaire enregistré.' : 'Partenariat désactivé : taux généraux.')
    } catch (e) {
      setMsg(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="ud3-box">
      <summary className="ud3-label" style={{ display: 'list-item', cursor: 'pointer', margin: 0 }}>
        Partenaire{data?.active ? ' ✓ activé' : ''}
      </summary>
      <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
        {data && (
          <>
            <button type="button" className={`${data.active ? 'btn-danger' : 'btn-primary'} ud3-btn`} disabled={busy} onClick={() => save(!data.active)}>
              {data.active ? 'Désactiver le partenaire' : 'Activer le partenaire'}
            </button>
            {data.active && (
              <>
                {[0, 1, 2].map((i) => (
                  <label key={i}>
                    <span className="muted small">Niveau {i + 1} (%) — général : {data.general[i]} %</span>
                    <input className="ud3-input" type="number" min="0" max="100" step="0.01" value={data.rates[i]}
                      onChange={(e) => setData({ ...data, rates: data.rates.map((r, j) => (j === i ? e.target.value : r)) })} />
                  </label>
                ))}
                <button type="button" className="btn-primary ud3-btn" disabled={busy} onClick={() => save(true)}>Enregistrer les pourcentages</button>
              </>
            )}
          </>
        )}
        {msg && <p className="muted small">{msg}</p>}
      </div>
    </details>
  )
}
