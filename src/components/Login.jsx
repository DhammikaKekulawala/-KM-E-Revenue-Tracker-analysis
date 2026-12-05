import { useState } from 'react'
import { supabase } from '../supabaseClient'

export default function Login() {
  const [mode, setMode] = useState('signin') // 'signin' | 'signup'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setMsg('')
    setBusy(true)
    const fn =
      mode === 'signin'
        ? supabase.auth.signInWithPassword({ email, password })
        : supabase.auth.signUp({ email, password })
    const { error } = await fn
    setBusy(false)
    if (error) {
      setMsg(error.message)
    } else if (mode === 'signup') {
      setMsg('Account created. If email confirmation is on, check your inbox, then sign in.')
      setMode('signin')
    }
  }

  return (
    <div className="center">
      <div className="card auth">
        <div className="brand big">
          <span className="brand-mark">◷</span>
          <span className="brand-name">Revenue Tracker</span>
        </div>
        <p className="muted">
          {mode === 'signin' ? 'Sign in to your account' : 'Create your account'}
        </p>

        <label>Email</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
        />

        <label>Password</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
        />

        <button className="primary" disabled={busy} onClick={submit}>
          {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Sign up'}
        </button>

        {msg && <p className="note">{msg}</p>}

        <p className="muted small">
          {mode === 'signin' ? 'No account yet?' : 'Already have an account?'}{' '}
          <button
            className="link"
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin')
              setMsg('')
            }}
          >
            {mode === 'signin' ? 'Sign up' : 'Sign in'}
          </button>
        </p>
      </div>
    </div>
  )
}
