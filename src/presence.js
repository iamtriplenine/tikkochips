// TIKKO-ONLINE-V1 : signale au serveur que l'application est ouverte et visible
import { API_URL } from './config'
import { getToken } from './api'

const id = Math.random().toString(36).slice(2) + Date.now().toString(36)

// TIKKO-INSTALLED-V1 : application ouverte depuis l'ecran d'accueil ?
let justInstalled = false
const installed = () => justInstalled || window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
window.addEventListener('appinstalled', () => { justInstalled = true; ping(false) })

function ping(leave) {
  const token = getToken()
  fetch(`${API_URL}/api/tikko/ping`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ id, leave, standalone: installed() }),
    keepalive: true,
  }).catch(() => {})
}

const beat = () => { if (document.visibilityState === 'visible') ping(false) }
beat()
setInterval(beat, 30000)
document.addEventListener('visibilitychange', () => ping(document.visibilityState !== 'visible'))

// TIKKO-ONLINE-V2 : connexion / deconnexion signalee aussitot
let lastToken = getToken()
setInterval(() => {
  const token = getToken()
  if (token === lastToken) return
  lastToken = token
  beat()
}, 2000)
