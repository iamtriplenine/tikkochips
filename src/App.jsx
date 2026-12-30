import { applyAccent } from './accent'
import { syncPush, forgetPush } from './push'
import { useEffect, useState } from 'react'
import Signup from './pages/Signup'
import Home from './pages/Home'
import Placeholder from './pages/Placeholder'
import Profile from './pages/Profile'
import Team from './pages/Team'
import Invest from './pages/Invest'
import AdminAlert from './components/AdminAlert'
import BottomNav from './components/BottomNav'
import { fetchMe, getToken, setToken, startTracking } from './api'

export default function App() {
  useEffect(() => startTracking(), [])
  const [token, setTokenState] = useState(getToken)
  useEffect(() => { if (token) syncPush() }, [token]) // TIKKO-WEBPUSH-V1
  const [me, setMe] = useState(null)
  useEffect(() => { applyAccent(me?.accent) }, [me?.accent]) // TIKKO-ACCENT-V1
  const [tab, setTab] = useState('home')
  const [version, setVersion] = useState(0)

  const logout = () => {
    forgetPush(getToken())
    setToken(null)
    setMe(null)
    setTokenState(null)
  }

  const enter = (newToken, user) => {
    setToken(newToken)
    setMe(user)
    setTab('home')
    setTokenState(newToken)
  }

  // Session existante : on récupère le profil ; session expirée => retour à l'inscription
  useEffect(() => {
    if (!token) return undefined
    let off = false
    fetchMe(token)
      .then((r) => {
        if (!off) setMe(r.user)
      })
      .catch((e) => {
        if (!off && e.status === 401) logout()
      })
    return () => {
      off = true
    }
  }, [token])

  // Solde toujours à jour : rafraîchi toutes les 15 s, au retour sur l'appli et à chaque changement d'onglet
  useEffect(() => {
    if (!token) return undefined
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      fetchMe(token)
        .then((r) => setMe(r.user))
        .catch(() => {})
    }
    const timer = setInterval(refresh, 15000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [token])

  useEffect(() => {
    if (token) fetchMe(token).then((r) => setMe(r.user)).catch(() => {})
  }, [tab, token])

  return (
    <div className="app">
      {!token ? (
        <Signup onEnter={enter} />
      ) : (
        <>
          {tab === 'home' && <Home key={`home${version}`} me={me} onUpdate={setMe} />}
          {tab === 'invest' && <Invest key="invest" token={token} />}
          {tab === 'team' && <Team key="team" token={token} />}
          {tab === 'profile' && <Profile key="profile" me={me} onUpdate={setMe} onLogout={logout} />}
          <BottomNav active={tab} onChange={setTab} />
          {me?.isAdmin && <AdminAlert onPanelClose={() => setVersion((v) => v + 1)} />}
        </>
      )}
    </div>
  )
}
