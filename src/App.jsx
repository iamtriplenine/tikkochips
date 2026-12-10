import { useEffect, useState } from 'react'
import Signup from './pages/Signup'
import Home from './pages/Home'
import Placeholder from './pages/Placeholder'
import BottomNav from './components/BottomNav'
import { fetchMe, getToken, setToken } from './api'

export default function App() {
  const [token, setTokenState] = useState(getToken)
  const [me, setMe] = useState(null)
  const [tab, setTab] = useState('home')

  const logout = () => {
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

  return (
    <div className="app">
      {!token ? (
        <Signup onEnter={enter} />
      ) : (
        <>
          {tab === 'home' && <Home key="home" me={me} />}
          {tab === 'invest' && <Placeholder title="Investir" key="invest" />}
          {tab === 'wallet' && <Placeholder title="Portefeuille" key="wallet" />}
          {tab === 'profile' && (
            <Placeholder title="Profil" key="profile">
              <button type="button" className="btn-ghost" onClick={logout}>
                Se déconnecter
              </button>
            </Placeholder>
          )}
          <BottomNav active={tab} onChange={setTab} />
        </>
      )}
    </div>
  )
}
