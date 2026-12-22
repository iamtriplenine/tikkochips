// Notifications Push Web (TIKKO-WEBPUSH-V1) : abonnement de l'appareil et lien avec le compte connecte.
import { API_URL } from './config'
import { getToken } from './api'

const supported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

function keyToBytes(base64url) {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4)
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

async function post(path, body, token) {
  try {
    const res = await fetch(`${API_URL}/api/tikko${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    })
    return res.ok
  } catch {
    return false
  }
}

async function subscribeAndLink(token) {
  const reg = await navigator.serviceWorker.register('/sw.js')
  await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    const res = await fetch(`${API_URL}/api/tikko/push/key`)
    const { key } = await res.json()
    if (!key) return
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(key) })
  }
  await post('/push/subscribe', { subscription: sub.toJSON() }, token)
}

// Au demarrage / apres connexion : si l'autorisation est deja accordee, on (re)lie l'appareil au compte. Aucune fenetre.
export async function syncPush() {
  try {
    const token = getToken()
    if (!token || !supported() || Notification.permission !== 'granted') return
    await subscribeAndLink(token)
  } catch {
    /* les notifications push ne doivent jamais gener l'appli */
  }
}

// A appeler depuis un clic : demande l'autorisation si besoin (une fois par session, sauf force), puis abonne l'appareil.
// La demande d'autorisation est lancee de facon synchrone dans le clic (obligatoire sur iPhone).
export async function enablePush(options = {}) {
  try {
    const token = getToken()
    if (!token || !supported() || Notification.permission === 'denied') return
    if (Notification.permission === 'default') {
      if (!options.force) {
        if (sessionStorage.getItem('tikko_push_asked')) return
        sessionStorage.setItem('tikko_push_asked', '1')
      }
      const result = await Notification.requestPermission()
      if (result !== 'granted') return
    }
    await subscribeAndLink(token)
  } catch {
    /* ignore */
  }
}

// Clic sur "Confirmer" le retrait : on demande l'autorisation des notifications et on relie l'appareil AVANT
// la creation du retrait, pour que la notification "demande enregistree" puisse partir. Attente maximale limitee.
export async function prepareWithdrawalPush() {
  try {
    if (!supported()) return
    const wait = Notification.permission === 'granted' ? 4000 : 20000
    await Promise.race([enablePush({ force: true }), new Promise((resolve) => setTimeout(resolve, wait))])
  } catch {
    /* ne jamais bloquer le retrait */
  }
}

// A la deconnexion : l'appareil n'est plus associe a ce compte.
export async function forgetPush(token) {
  try {
    if (!token || !supported()) return
    const reg = await navigator.serviceWorker.getRegistration('/sw.js')
    const sub = reg ? await reg.pushManager.getSubscription() : null
    if (sub) await post('/push/unsubscribe', { endpoint: sub.endpoint }, token)
  } catch {
    /* ignore */
  }
}
