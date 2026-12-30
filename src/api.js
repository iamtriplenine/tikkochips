import { API_URL, TOKEN_KEY } from './config'

export const getToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}
export const setToken = (token) => {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* stockage indisponible : on ignore */
  }
}

async function call(path, body, token) {
  let res
  try {
    res = await fetch(`${API_URL}/api/tikko${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new Error('Serveur injoignable. Réessaie dans un instant.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const error = new Error(data.error || 'Une erreur est survenue.')
    error.status = res.status
    throw error
  }
  return data
}

export const register = (body) => call('/register', body)
export const setGender = (token, gender) => call('/gender', { gender }, token) // TIKKO-GENRE-V1
export const login = (body) => call('/login', body)
export const fetchMe = (token) => call('/me', null, token)

export const updateProfile = (token, body) => call('/profile', body, token)
export const changePassword = (token, body) => call('/password', body, token)

// ---------- Vitrine (TIKKO-VITRINE-V1) ----------
export const fetchPosts = (token, before) => call(`/posts${before ? `?before=${before}` : ''}`, null, token)
export const publishPost = (token, body) => call('/posts', body, token)
export const deletePost = (token, id) => call('/posts/delete', { id }, token)

// ---------- Produits ----------
export const fetchProducts = () => call('/products')

async function adminCall(path, code, body = {}) {
  let res
  try {
    res = await fetch(`${API_URL}/api/tikko/admin${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Code': code, ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}) }, // TIKKO-ADMINPHONE-V1
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error('Serveur injoignable. Réessaie dans un instant.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Une erreur est survenue.')
  return data
}
export const adminAlerts = () => adminCall('/alerts', '') // TIKKO-ALERTE-V1
export const adminCheck = (code) => adminCall('/check', code)
export const adminAddProduct = (code, body) => adminCall('/products', code, body)
export const adminDeleteProduct = (code, id) => adminCall('/products/delete', code, { id })
export const adminToggleProduct = (code, id, available) => adminCall('/products/toggle', code, { id, available })

export const fetchTeam = (token) => call('/team', null, token)
export const fetchRanking = (token) => call('/ranking', null, token) // TIKKO-RANK-V1
export const fetchEarnings = (token) => call('/earnings', null, token)
export const adminStats = (code) => adminCall('/stats', code)
export const adminUsers = (code) => adminCall('/users', code)
export const adminUserDetail = (code, id) => adminCall('/users/detail', code, { id })

// Statistiques : visite (1 fois par session) + zones touchées
function track(body) {
  fetch(`${API_URL}/api/tikko/track`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {})
}
export function startTracking() {
  try {
    if (!sessionStorage.getItem('tikko_visit')) {
      sessionStorage.setItem('tikko_visit', '1')
      track({ type: 'visit' })
    }
  } catch {
    /* stockage indisponible */
  }
  const onTap = (e) => {
    const el = e.target.closest?.('[data-track], button, a, .product-card')
    if (!el || el.closest('.admin-screen, .sheet-backdrop')) return
    const label =
      el.dataset.track ||
      el.getAttribute('aria-label') ||
      el.querySelector?.('strong')?.textContent ||
      el.textContent
    const target = String(label || '').replace(/\s+/g, ' ').trim().slice(0, 60)
    if (target) track({ type: 'tap', target })
  }
  document.addEventListener('click', onTap, true)
  return () => document.removeEventListener('click', onTap, true)
}

// ---------- Recharges ----------
export const fetchDepositInfo = () => call('/deposit-info')
export const fetchMyDeposits = (token) => call('/deposits', null, token)
export const createDeposit = (token, body) => call('/deposits', body, token)
export const adminDeposits = (code, status) => adminCall('/deposits', code, { status })
export const adminDecideDeposit = (code, id, action, amount) => adminCall('/deposits/decide', code, { id, action, amount })
export const adminSettings = (code, values) => adminCall('/settings', code, values ? { save: true, ...values } : {})

// ---------- Achats ----------
export const buyProduct = (token, productId) => call('/buy', { productId }, token)
export const fetchOrders = (token) => call('/orders', null, token)

// ---------- Retraits ----------
export const fetchWithdrawalInfo = (token) => call('/withdrawal-info', null, token)
export const fetchMyWithdrawals = (token) => call('/withdrawals', null, token)
export const createWithdrawal = (token, amount, pin) => call('/withdrawals', { amount, pin }, token) // TIKKO-WDPIN-V1
export const saveWithdrawalSetup = (token, data) => call('/withdrawal-setup', data, token)
export const adminDeleteRecords = (code, payload) => adminCall('/records/delete', code, payload) // TIKKO-DELRECORDS-V1
export const adminDeleteOrder = (code, id) => adminCall('/orders/delete', code, { id }) // TIKKO-DELORDER-V1
export const adminDeleteUser = (code, id) => adminCall('/users/delete', code, { id }) // TIKKO-DELUSER-V1
export const adminResetWdPin = (code, id) => adminCall('/users/reset-wd-pin', code, { id })
export const adminAdjustBalance = (code, id, field, delta, reason) => adminCall('/users/adjust-balance', code, { id, field, delta, reason })
export const adminLaunchWithdrawal = (code, id, amount) => adminCall('/users/launch-withdrawal', code, { id, amount })
export const adminLogoutUser = (code, id) => adminCall('/users/logout', code, { id })
export const adminSetPassword = (code, id, password) => adminCall('/users/set-password', code, { id, password })
export const adminWithdrawals = (code, status) => adminCall('/withdrawals', code, { status })
export const adminDecideWithdrawal = (code, id, action) => adminCall('/withdrawals/decide', code, { id, action })

// ---------- Photo de profil ----------
export const fetchLevel = (token) => call('/level', undefined, token) // TIKKO-LEVEL-V1
export const saveAccent = (token, accent) => call('/accent', { accent }, token) // TIKKO-ACCENT-V1
export const uploadAvatar = (token, image) => call('/avatar', { image }, token)

// ---------- Cadeaux : TIKKO-GIFTS-V1 ----------
export const claimGift = (token, code) => call('/gifts/claim', { code }, token)
export const adminGifts = (code) => adminCall('/gifts', code)
export const adminSaveGift = (code, body) => adminCall('/gifts/save', code, body)
export const adminToggleGift = (code, id) => adminCall('/gifts/toggle', code, { id })
export const adminDeleteGift = (code, id) => adminCall('/gifts/delete', code, { id })

// ---------- Lien Telegram des cadeaux : TIKKO-GIFTS-TG-V1 ----------
export const fetchGiftInfo = () => call('/gifts/info')
export const adminGiftTelegram = (code, link) => adminCall('/gifts/telegram', code, link === undefined ? {} : { link })

// ---------- Notifications ----------
export const fetchNotifications = (token) => call('/notifications', null, token)
export const markNotificationsRead = (token) => call('/notifications/read', {}, token)
export const adminNotifications = (code) => adminCall('/notifications', code)
export const adminSendNotification = (code, body) => adminCall('/notifications/send', code, body)
export const notifImageUrl = (path) => (path ? `${API_URL}${path}` : '') // TIKKO-NOTIFIMG-V1
export const adminDeleteScheduledNotification = (code, id) => adminCall('/notifications/scheduled/delete', code, { id })
export const adminDeleteNotification = (code, id) => adminCall('/notifications/delete', code, { id })

// ---------- Assistance : TIKKO-SUPPORT-V1 ----------
export const deleteSupport = (token, id) => call('/support/delete', { id }, token) // TIKKO-MSGDEL-V1
export const adminSupportDelete = (code, userId, id) => adminCall('/support/delete', code, { userId, id })
export const fetchSupport = (token) => call('/support', null, token)
export const sendSupport = (token, text, image, audio, replyTo) => call('/support', { text, image, audio, replyTo }, token) // TIKKO-VOICE-V1
export const mediaUrl = (path) => (path ? `${API_URL}${path}` : '') // TIKKO-SUPPORTIMG-V1
export const adminSupportThreads = (code) => adminCall('/support/threads', code)
export const adminSupportThread = (code, userId) => adminCall('/support/thread', code, { userId })
export const adminSupportReply = (code, userId, text, image, audio, replyTo) => adminCall('/support/reply', code, { userId, text, image, audio, replyTo })
export const reactToNotification = (token, id, emoji) => call('/notifications/react', { id, emoji }, token)
export const adminPushTemplates = (code) => adminCall('/push/templates', code) // TIKKO-PUSHTPL-V1
export const adminDeletePushTemplate = (code, id) => adminCall('/push/templates/delete', code, { id })
export const adminSendPush = (code, body) => adminCall('/push/send', code, body) // TIKKO-PUSHADMIN-V1
export const adminOnline = (code) => adminCall('/online', code) // TIKKO-ONLINE-V1
export const adminGiftNotif = (code) => adminCall('/gifts/notif', code) // TIKKO-GIFTSEND-V1
export const adminGiftNotify = (code, body) => adminCall('/gifts/notify', code, body)
export const adminPickUsers = (code) => adminCall('/users/pick', code) // TIKKO-PICKER-V1
export const adminCleanup = (code, body) => adminCall('/users/cleanup', code, body) // TIKKO-CLEANUP-V1
export const adminPushStatus = (code, userId, ask) => adminCall('/users/push-status', code, { userId, ask }) // TIKKO-PUSHASK-V1

// ---------- Pointage ----------
export const fetchCheckin = (token) => call('/checkin', null, token)
export const doCheckin = (token) => call('/checkin', {}, token)
export const adminCheckin = (code, body) => adminCall('/checkin', code, body)

// ---------- Partenaire ----------
export const adminPartner = (code, id, save) => adminCall('/users/partner', code, { id, save })
