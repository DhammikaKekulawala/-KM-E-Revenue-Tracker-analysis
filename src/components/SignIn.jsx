import { useEffect, useRef, useState } from 'react'
import { initGoogle, promptOneTap, renderGoogleButton } from '../lib/auth'
import { API_URL, GOOGLE_CLIENT_ID } from '../config'
import { IconBolt } from './Icons'

// Full-page sign-in, or (overlay) a modal shown when the 1-hour Google
// sign-in expires mid-use — the app stays mounted so unsaved input is kept.
export default function SignIn({ onCredential, message, overlay = false, onCancel }) {
  const btnRef = useRef(null)
  const [loadErr, setLoadErr] = useState('')
  const missing = [!API_URL && 'VITE_API_URL', !GOOGLE_CLIENT_ID && 'VITE_GOOGLE_CLIENT_ID'].filter(Boolean)

  useEffect(() => {
    if (missing.length) return
    let alive = true
    initGoogle(onCredential)
      .then(() => {
        if (!alive) return
        renderGoogleButton(btnRef.current)
        promptOneTap()
      })
      .catch(() => alive && setLoadErr('Could not load Google sign-in. Check your connection or ad-blocker, then reload.'))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onCredential])

  const card = (
    <div className="card auth" role={overlay ? 'dialog' : undefined} aria-modal={overlay || undefined} aria-labelledby="signin-title">
      <div className="auth-mark">
        <IconBolt width={28} height={28} />
      </div>
      <h1 id="signin-title">{overlay ? 'Sign in again' : 'Revenue Tracker'}</h1>
      <p className="muted">
        {overlay
          ? 'Your Google sign-in expired. Sign in to continue — your unsaved changes are kept.'
          : 'Daily KM & E-meter costs and net revenue. Your data is saved in your own Google Sheet.'}
      </p>

      {missing.length > 0 ? (
        <div className="alert error">
          Missing configuration: <b>{missing.join(', ')}</b>. Add it to <code>.env</code> (local) or the Vercel
          environment variables, then rebuild.
        </div>
      ) : (
        <div className="gbtn" ref={btnRef} />
      )}

      {loadErr && <div className="alert error">{loadErr}</div>}
      {message && <div className="alert">{message}</div>}

      {overlay && onCancel && (
        <button className="btn link" onClick={onCancel}>
          Sign out instead
        </button>
      )}
    </div>
  )

  if (overlay) return <div className="modal-backdrop">{card}</div>
  return <div className="auth-page">{card}</div>
}
