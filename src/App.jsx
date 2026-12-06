import { useCallback, useEffect, useRef, useState } from 'react'
import { api, configureApi, isAuthError } from './lib/api'
import { clearToken, googleSignOut, loadStoredSession, sessionFromToken, storeToken } from './lib/auth'
import { plain } from './lib/calc'
import { useToast } from './components/Toast'
import SignIn from './components/SignIn'
import Entry from './components/Entry'
import Report from './components/Report'
import Rates from './components/Rates'
import { IconBolt, IconEntry, IconLogout, IconRates, IconReport } from './components/Icons'

const VIEWS = [
  { id: 'entry', label: 'Daily entry', short: 'Entry', Icon: IconEntry },
  { id: 'report', label: 'Report', short: 'Report', Icon: IconReport },
  { id: 'rates', label: 'Rates', short: 'Rates', Icon: IconRates },
]

const readView = () => {
  try {
    const v = localStorage.getItem('rt_view')
    return VIEWS.some((x) => x.id === v) ? v : 'entry'
  } catch {
    return 'entry'
  }
}

export default function App() {
  const toast = useToast()
  const [session, setSession] = useState(loadStoredSession)
  const [reauth, setReauth] = useState(false)
  const [authMsg, setAuthMsg] = useState('')
  const [view, setViewState] = useState(readView)
  const [openDate, setOpenDate] = useState(null)
  const [settings, setSettings] = useState(null)

  const sessionRef = useRef(session)
  sessionRef.current = session

  const signOut = useCallback((message = '') => {
    clearToken()
    googleSignOut()
    setSession(null)
    setSettings(null)
    setReauth(false)
    setAuthMsg(message)
  }, [])

  // Configure the API client during render so children's first effects
  // (which run before this component's effects) already have a token getter.
  configureApi({
    getToken: () => {
      const s = sessionRef.current
      return s && s.exp > Date.now() + 30_000 ? s.token : null
    },
    onAuthError: (err) => (err.code === 'FORBIDDEN' ? signOut(err.message) : setReauth(true)),
  })

  const handleCredential = useCallback((credential) => {
    const s = sessionFromToken(credential)
    if (!s) {
      setAuthMsg('Google returned an expired sign-in. Please try again.')
      return
    }
    storeToken(credential)
    setSession(s)
    setReauth(false)
    setAuthMsg('')
  }, [])

  // Load KM rate once signed in (and retry after re-authentication if it failed)
  useEffect(() => {
    if (!session || settings) return
    api('getSettings')
      .then(setSettings)
      .catch((e) => !isAuthError(e) && toast.error(e.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.token])

  const setView = (v) => {
    setViewState(v)
    setOpenDate(null)
    try {
      localStorage.setItem('rt_view', v)
    } catch {
      /* ignore */
    }
  }

  const openDay = (date) => {
    setOpenDate(date)
    setViewState('entry')
  }

  if (!session) return <SignIn onCredential={handleCredential} message={authMsg} />

  const kmRate = settings?.km_rate ?? 0
  const rateMissing = settings !== null && !settings.km_rate
  const { user } = session
  const avatar = user.picture ? (
    <img className="avatar" src={user.picture} alt="" referrerPolicy="no-referrer" />
  ) : (
    <span className="avatar">{(user.name || user.email || '?')[0].toUpperCase()}</span>
  )

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">
            <IconBolt />
          </span>
          <span className="brand-name">Revenue Tracker</span>
        </div>

        <nav className="side-nav" aria-label="Main">
          {VIEWS.map(({ id, label, Icon }) => (
            <button
              key={id}
              className={'nav' + (view === id ? ' on' : '')}
              aria-current={view === id ? 'page' : undefined}
              onClick={() => setView(id)}
            >
              <Icon />
              <span>{label}</span>
              {id === 'rates' && rateMissing && <span className="dot" title="Set your KM rate" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="rate-chip">
            <span>KM rate</span>
            <b>{settings ? plain(kmRate) : '…'}</b>
          </div>
          <div className="user">
            {avatar}
            <div className="user-text">
              <b>{user.name || 'Signed in'}</b>
              <span>{user.email}</span>
            </div>
            <button className="icon-btn on-dark" title="Sign out" aria-label="Sign out" onClick={() => signOut()}>
              <IconLogout />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">
            <IconBolt />
          </span>
          <span className="brand-name">Revenue Tracker</span>
        </div>
        <div className="topbar-right">
          {avatar}
          <button className="icon-btn" title="Sign out" aria-label="Sign out" onClick={() => signOut()}>
            <IconLogout />
          </button>
        </div>
      </header>

      <main className="main">
        {rateMissing && view !== 'rates' && (
          <div className="banner">
            <span>Set your KM rate so battery expense is calculated.</span>
            <button className="btn link" onClick={() => setView('rates')}>
              Set KM rate
            </button>
          </div>
        )}
        {view === 'entry' && <Entry key={openDate || 'today'} kmRate={kmRate} initialDate={openDate} />}
        {view === 'report' && <Report kmRate={kmRate} onOpenDay={openDay} />}
        {view === 'rates' && <Rates settings={settings} onSaved={setSettings} />}
      </main>

      {/* Mobile bottom tabs */}
      <nav className="tabbar" aria-label="Main">
        {VIEWS.map(({ id, short, Icon }) => (
          <button
            key={id}
            className={'tab' + (view === id ? ' on' : '')}
            aria-current={view === id ? 'page' : undefined}
            onClick={() => setView(id)}
          >
            <Icon />
            <span>{short}</span>
            {id === 'rates' && rateMissing && <span className="dot" />}
          </button>
        ))}
      </nav>

      {reauth && <SignIn overlay onCredential={handleCredential} onCancel={() => signOut()} />}
    </div>
  )
}
