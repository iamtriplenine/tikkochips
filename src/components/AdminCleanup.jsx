import { Fragment, useEffect, useState } from 'react'
import { adminCleanup } from '../api'

export default function Cleanup({ code, children }) {
  const [open, setOpen] = useState(false)
  const [hours, setHours] = useState('24')
  const [found, setFound] = useState(null)
  const [saved, setSaved] = useState(0)
  const [word, setWord] = useState('')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    adminCleanup(code, { action: 'status' }).then((r) => setSaved(r.saved)).catch((e) => setError(e.message))
  }, [code])

  const run = async (body, done) => {
    setBusy(true)
    setError('')
    setMsg('')
    try {
      const r = await adminCleanup(code, body)
      setSaved(r.saved)
      done(r)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  const after = (text) => { setFound(null); setWord(''); setMsg(text); setVersion((v) => v + 1) }

  return (
    <>
      <button type="button" className="btn-ghost" onClick={() => setOpen(!open)}>🧹 Nettoyer les comptes inactifs {open ? '▲' : '▼'}</button>
      {open && (
        <div className="admin-form">
          <p className="muted small">Comptes sans dépôt (ni en attente) et sans filleul. Les comptes avec produit, badge ou solde retirable sont épargnés.</p>
          <label className="admin-label">
            <span className="muted small">Épargner les inscrits depuis moins de (heures, 0 = aucun)</span>
            <input className="field" inputMode="numeric" value={hours} onChange={(e) => { setHours(e.target.value.replace(/\D/g, '')); setFound(null) }} />
          </label>
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => run({ action: 'preview', hours: Number(hours) }, (r) => setFound(r.users))}>Voir les comptes concernés</button>
          {found && (
            <>
              <p className="small"><strong>{found.length} compte(s) concerné(s)</strong></p>
              <div className="admin-list" style={{ maxHeight: 220, overflowY: 'auto' }}>
                {found.map((u) => <p className="small" key={u.id}>{u.name} — {u.contact}{u.balance > 0 ? ` — solde ${u.balance}` : ''}</p>)}
              </div>
              {found.length > 0 && (
                <>
                  <input className="field" placeholder="Tapez SUPPRIMER pour confirmer" value={word} onChange={(e) => setWord(e.target.value)} />
                  <button type="button" className="btn-danger" disabled={busy || word.trim().toUpperCase() !== 'SUPPRIMER'}
                    onClick={() => run({ action: 'delete', hours: Number(hours), ids: found.map((u) => u.id) }, (r) => after(`${r.done} compte(s) supprimé(s) et sauvegardé(s).`))}>
                    {busy ? 'En cours…' : `Supprimer ${found.length} compte(s)`}
                  </button>
                </>
              )}
            </>
          )}
          <button type="button" className="btn-primary" disabled={busy || !saved}
            onClick={() => run({ action: 'restore' }, (r) => after(`${r.done} compte(s) restauré(s).${r.skipped ? ` ${r.skipped} laissé(s) en sauvegarde (numéro réinscrit depuis).` : ''}`))}>
            Restaurer tous les comptes sauvegardés ({saved})
          </button>
          {error && <p className="admin-error">{error}</p>}
          {msg && <p className="small">{msg}</p>}
        </div>
      )}
      <Fragment key={version}>{children}</Fragment>
    </>
  )
}
