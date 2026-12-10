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
export const login = (body) => call('/login', body)
export const fetchMe = (token) => call('/me', null, token)

export const updateProfile = (token, body) => call('/profile', body, token)
export const changePassword = (token, body) => call('/password', body, token)

// ---------- Produits ----------
export const fetchProducts = () => call('/products')

async function adminCall(path, code, body = {}) {
  let res
  try {
    res = await fetch(`${API_URL}/api/tikko/admin${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Code': code },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error('Serveur injoignable. Réessaie dans un instant.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Une erreur est survenue.')
  return data
}
export const adminCheck = (code) => adminCall('/check', code)
export const adminAddProduct = (code, body) => adminCall('/products', code, body)
export const adminDeleteProduct = (code, id) => adminCall('/products/delete', code, { id })

export const fetchTeam = (token) => call('/team', null, token)
