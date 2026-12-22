import { useEffect, useState } from 'react'
import { adminOnline } from '../api'

export default function OnlineNow({ code }) {
  const [data, setData] = useState(null)

  useEffect(() => {
    const load = () => adminOnline(code).then(setData).catch(() => {})
    load()
    const timer = setInterval(load, 10000)
    return () => clearInterval(timer)
  }, [code])

  return (
    <>
      <h3 className="admin-sub">🟢 En ligne maintenant</h3>
      <div className="admin-kpis">
        <div className="admin-kpi"><strong>{data ? data.total : '…'}</strong><span className="muted small">Personnes sur l’application</span></div>
        <div className="admin-kpi"><strong>{data ? data.members : '…'}</strong><span className="muted small">Membres connectés</span></div>
      </div>
      {data?.names.length > 0 && <p className="muted small">{data.names.join(', ')}</p>}
    </>
  )
}
