import { useEffect, useState } from 'react'
import { adminPickUsers } from '../api'

const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export default function UserPicker({ code, picked, onChange }) {
  const [users, setUsers] = useState(null)
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    adminPickUsers(code).then((r) => setUsers(r.users || [])).catch((e) => setError(e.message))
  }, [code])

  const text = norm(query.trim())
  const digits = /^[\d\s+]+$/.test(query) ? query.replace(/\D/g, '') : ''
  const chosen = new Set(picked.map((u) => u.id))
  const matches = !text ? [] : (users || []).filter((u) =>
    digits ? String(u.contact).replace(/\D/g, '').includes(digits) : norm(`${u.name} ${u.contact}`).includes(text))
  const toggle = (u) => onChange(chosen.has(u.id) ? picked.filter((p) => p.id !== u.id) : [...picked, u])

  return (
    <>
      <input className="field" type="search" placeholder="Rechercher un nom ou un numéro" value={query}
        onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }} />
      {error && <p className="admin-error">{error}</p>}
      {text && (
        <div className="admin-list" style={{ maxHeight: 260, overflowY: 'auto' }}>
          {!users && <p className="muted small">Chargement…</p>}
          {users && !matches.length && <p className="muted small">Aucun résultat.</p>}
          {matches.length > 1 && (
            <button type="button" className="btn-ghost" onClick={() => onChange([...picked, ...matches.filter((u) => !chosen.has(u.id))])}>
              Tout sélectionner ({matches.length})
            </button>
          )}
          {matches.slice(0, 50).map((u) => (
            <label className="admin-item" key={u.id} style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={chosen.has(u.id)} onChange={() => toggle(u)} />
              <span className="row-text"><strong>{u.name}</strong><span className="muted small">{u.contact}</span></span>
            </label>
          ))}
          {matches.length > 50 && <p className="muted small">Précisez la recherche pour voir les autres.</p>}
        </div>
      )}
      {picked.length > 0 && (
        <>
          <p className="small">{picked.length} personne(s) sélectionnée(s) · <button type="button" className="btn-ghost" onClick={() => onChange([])}>Tout retirer</button></p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, maxHeight: 120, overflowY: 'auto' }}>
            {picked.map((u) => <button type="button" className="btn-ghost" key={u.id} onClick={() => toggle(u)}>{u.name} ✕</button>)}
          </div>
        </>
      )}
    </>
  )
}
