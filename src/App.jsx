import { useState } from 'react'
import Signup from './pages/Signup'
import Home from './pages/Home'
import Placeholder from './pages/Placeholder'
import BottomNav from './components/BottomNav'
import { SESSION_KEY } from './config'

const readSession = () => {
  try {
    return localStorage.getItem(SESSION_KEY) === '1'
  } catch {
    return false
  }
}
const writeSession = (on) => {
  try {
    if (on) localStorage.setItem(SESSION_KEY, '1')
    else localStorage.removeItem(SESSION_KEY)
  } catch {
    /* stockage indisponible : on ignore */
  }
}

export default function App() {
  const [authed, setAuthed] = useState(readSession)
  const [tab, setTab] = useState('home')

  const enter = () => {
    writeSession(true)
    setTab('home')
    setAuthed(true)
  }
  const logout = () => {
    writeSession(false)
    setAuthed(false)
  }

  return (
    <div className="app">
      {!authed ? (
        <Signup onEnter={enter} />
      ) : (
        <>
          {tab === 'home' && <Home key="home" />}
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
