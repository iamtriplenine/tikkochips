// TIKKO-PUSHASK-V1 : propose d'activer les notifications des la connexion, ou a la demande de l'admin
import { API_URL } from './config'
import { getToken } from './api'
import { enablePush, syncPush } from './push'

let box = null
let lastToken = null
let requested = false
let lastCheck = 0

async function status(done) {
  const res = await fetch(`${API_URL}/api/tikko/push/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify({ done }),
  })
  return res.ok && (await res.json()).requested
}

const close = () => { box?.remove(); box = null }

function show(text, canActivate) {
  if (box) return
  box = document.createElement('div')
  box.setAttribute('role', 'dialog')
  box.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(84px + env(safe-area-inset-bottom,0px));max-width:420px;margin:auto;z-index:2000;background:#15151d;color:#fff;border:1px solid #f5b301;border-radius:16px;padding:14px;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.5)'
  const p = document.createElement('p')
  p.textContent = text
  p.style.margin = '0 0 10px'
  box.append(p)
  const button = (label, main, action) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = label
    b.style.cssText = `margin:0 4px;padding:10px 16px;border-radius:10px;font-weight:700;border:1px solid #f5b301;background:${main ? '#f5b301' : 'transparent'};color:${main ? '#111' : '#fff'}`
    b.onclick = action
    box.append(b)
  }
  if (canActivate) {
    button('Activer maintenant', true, async () => {
      const asking = enablePush({ force: true }) // lance dans le clic (obligatoire sur iPhone)
      close()
      await asking
      if (Notification.permission === 'granted') { requested = false; status(true).catch(() => {}) }
    })
  }
  button(canActivate ? 'Plus tard' : 'Fermer', false, () => { sessionStorage.setItem('tikko_push_later', '1'); close() })
  document.body.append(box)
}

async function check() {
  const token = getToken()
  if (!token) { lastToken = null; requested = false; close(); return }
  if (token !== lastToken || Date.now() - lastCheck > 60000) {
    lastToken = token
    lastCheck = Date.now()
    requested = await status(false).catch(() => false)
  }
  if (sessionStorage.getItem('tikko_push_later')) return
  const supported = 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator
  if (!supported) {
    if (requested) show('Pour recevoir nos notifications, installez d’abord l’application sur votre écran d’accueil, puis ouvrez-la.', false)
  } else if (Notification.permission === 'default') {
    show('Activez les notifications pour suivre vos retraits, dépôts et cadeaux.', true)
  } else if (requested && Notification.permission === 'denied') {
    show('Les notifications sont bloquées : autorisez-les dans les réglages de ce site.', false)
  } else if (requested && Notification.permission === 'granted') {
    requested = false
    await syncPush()
    status(true).catch(() => {})
  }
}

setInterval(check, 5000)
