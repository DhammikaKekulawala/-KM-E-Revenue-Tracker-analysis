// Client for the Google Apps Script backend.
//
// Requests are POSTed as text/plain so the browser sends a "simple" request
// (no CORS preflight — Apps Script cannot answer OPTIONS). The backend always
// replies with JSON: { ok: true, data } or { ok: false, code, error }.

import { API_URL } from '../config'

export class ApiError extends Error {
  constructor(message, code = 'ERROR') {
    super(message)
    this.code = code
  }
}

/** True for errors the sign-in overlay already handles (don't toast them). */
export const isAuthError = (e) => e?.code === 'AUTH' || e?.code === 'FORBIDDEN'

let getToken = () => null
let onAuthError = () => {}

export function configureApi(opts) {
  getToken = opts.getToken
  onAuthError = opts.onAuthError
}

export async function api(action, params = {}) {
  if (!API_URL) {
    throw new ApiError('VITE_API_URL is not set. Add your Apps Script web app URL to .env.', 'CONFIG')
  }

  const idToken = getToken()
  if (!idToken) {
    const err = new ApiError('Please sign in again.', 'AUTH')
    onAuthError(err)
    throw err
  }

  let res
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, params, idToken }),
    })
  } catch {
    throw new ApiError(
      'Cannot reach the Google Sheet backend. Check your internet connection, and that the Apps Script ' +
        'deployment has "Who has access: Anyone".',
      'NETWORK'
    )
  }

  let body
  try {
    body = await res.json()
  } catch {
    throw new ApiError('Unexpected reply from the backend. Check VITE_API_URL (it must end in /exec).', 'BAD_RESPONSE')
  }

  if (!body.ok) {
    const err = new ApiError(body.error || 'Request failed.', body.code)
    if (isAuthError(err)) onAuthError(err)
    throw err
  }
  return body.data
}
