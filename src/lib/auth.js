// "Sign in with Google" using Google Identity Services (GIS).
// The GIS script is loaded in index.html. Google gives us an ID token (a signed
// JWT, valid ~1 hour). We send it with every request and the Apps Script
// backend verifies it with Google and checks the email is allowed.

import { GOOGLE_CLIENT_ID } from '../config'

const KEY = 'rt_id_token'

export function decodeJwt(token) {
  const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), '='))
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  return JSON.parse(new TextDecoder().decode(bytes))
}

/** Returns { token, exp, user } if a still-valid token is stored, else null. */
export function sessionFromToken(token) {
  try {
    const c = decodeJwt(token)
    const exp = c.exp * 1000
    if (exp < Date.now() + 60_000) return null
    return { token, exp, user: { email: c.email, name: c.name || '', picture: c.picture || '' } }
  } catch {
    return null
  }
}

export function loadStoredSession() {
  try {
    const t = localStorage.getItem(KEY)
    return t ? sessionFromToken(t) : null
  } catch {
    return null
  }
}

export function storeToken(token) {
  try {
    localStorage.setItem(KEY, token)
  } catch {
    /* private mode — session lasts until reload */
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}

function waitForGoogle(timeoutMs = 10_000) {
  return new Promise((resolve, reject) => {
    const start = Date.now()
    const tick = () => {
      const id = window.google?.accounts?.id
      if (id) return resolve(id)
      if (Date.now() - start > timeoutMs) return reject(new Error('Google sign-in failed to load'))
      setTimeout(tick, 100)
    }
    tick()
  })
}

let initialized = false
let listener = null

/** Initialise GIS once; the latest caller's callback receives credentials. */
export async function initGoogle(onCredential) {
  const gid = await waitForGoogle()
  listener = onCredential
  if (!initialized) {
    gid.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: (resp) => listener && listener(resp.credential),
      auto_select: true,
      cancel_on_tap_outside: false,
      use_fedcm_for_prompt: true,
    })
    initialized = true
  }
  return gid
}

export function renderGoogleButton(el) {
  const gid = window.google?.accounts?.id
  if (!gid || !el) return
  el.innerHTML = ''
  gid.renderButton(el, {
    type: 'standard',
    theme: 'outline',
    size: 'large',
    shape: 'pill',
    text: 'signin_with',
    logo_alignment: 'left',
    width: 260,
  })
}

/** One Tap / automatic sign-in for a returning user (may do nothing). */
export function promptOneTap() {
  window.google?.accounts?.id?.prompt()
}

export function googleSignOut() {
  window.google?.accounts?.id?.disableAutoSelect()
}
