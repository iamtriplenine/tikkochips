import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import AdminPanel, { CodePrompt } from './AdminPanel'
import { adminAlerts, fetchProducts } from '../api'

// TIKKO-ALERTE-V1 : alerte plein écran des dépôts et retraits à valider
const KEY = 'tikko_alerte_vue'
const readSeen = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {}
  } catch {
    return {}
  }
}

export default function AdminAlert({ onPanelClose }) {
  const [data, setData] = useState(null)
  const [seen, setSeen] = useState(readSeen)
  const [askCode, setAskCode] = useState(false)
  const [code, setCode] = useState('')
  const [products, setProducts] = useState([])
  const [target, setTarget] = useState('deposits')

  useEffect(() => {
    let off = false
    const check = () => {
      if (document.visibilityState !== 'visible') return
      adminAlerts()
        .then((r) => {
          if (!off) setData(r)
        })
        .catch(() => {})
    }
    check()
    const timer = setInterval(check, 10000)
    document.addEventListener('visibilitychange', check)
    return () => {
      off = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  const dep = data?.deposits
  const wd = data?.withdrawals
  const newDep = !!dep?.count && dep.last > (seen.deposits || 0)
  const newWd = !!wd?.count && wd.last > (seen.withdrawals || 0)
  const show = newDep || newWd

  useEffect(() => {
    if (show) navigator.vibrate?.([300, 150, 300])
  }, [show, dep?.last, wd?.last])

  const dismiss = () => {
    const next = { deposits: dep?.last || seen.deposits || 0, withdrawals: wd?.last || seen.withdrawals || 0 }
    setSeen(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      /* stockage indisponible */
    }
  }

  const open = (value) => {
    setAskCode(false)
    setTarget(newDep || !wd?.count ? 'deposits' : 'withdrawals')
    dismiss()
    fetchProducts()
      .then((r) => setProducts(r.products || []))
      .catch(() => {})
      .finally(() => setCode(value))
  }

  return (
    <>
      {show &&
        !askCode &&
        createPortal(
          <div className="admin-alert" role="alertdialog" aria-modal="true">
            <div className="admin-alert-box">
              <span className="admin-alert-icon">🔔</span>
              <h2>Demande à valider !</h2>
              {!!dep?.count && <p><strong>{dep.count}</strong> dépôt(s) en attente</p>}
              {!!wd?.count && <p><strong>{wd.count}</strong> retrait(s) en attente</p>}
              <button type="button" className="btn-primary" onClick={() => setAskCode(true)}>
                Aller voir
              </button>
              <button type="button" className="btn-ghost" onClick={dismiss}>
                Quitter
              </button>
            </div>
          </div>,
          document.body,
        )}
      {askCode && <CodePrompt className="alert-code" onClose={() => setAskCode(false)} onSuccess={open} />}
      {code && (
        <AdminPanel
          code={code}
          initialTab={target}
          products={products}
          onChange={setProducts}
          onClose={() => {
            setCode('')
            onPanelClose()
          }}
        />
      )}
    </>
  )
}
