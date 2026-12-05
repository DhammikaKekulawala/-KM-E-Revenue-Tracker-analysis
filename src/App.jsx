import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import Login from './components/Login'
import Entry from './components/Entry'
import Report from './components/Report'
import Rates from './components/Rates'

export default function App() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState('entry') // 'entry' | 'report' | 'rates'
  const [rates, setRates] = useState({ km_rate: 0, e_rate: 0 })

  // Track auth session
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  // Load the user's rates once signed in
  const loadRates = async () => {
    const { data } = await supabase.from('settings').select('km_rate, e_rate').maybeSingle()
    if (data) setRates(data)
  }
  useEffect(() => {
    if (session) loadRates()
  }, [session])

  if (loading) return <div className="center muted">Loading…</div>
  if (!session) return <Login />

  const ratesMissing = !rates.km_rate && !rates.e_rate

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">◷</span>
          <span className="brand-name">Revenue Tracker</span>
        </div>
        <nav>
          <button className={view === 'entry' ? 'nav on' : 'nav'} onClick={() => setView('entry')}>
            Daily entry
          </button>
          <button className={view === 'report' ? 'nav on' : 'nav'} onClick={() => setView('report')}>
            Report
          </button>
          <button className={view === 'rates' ? 'nav on' : 'nav'} onClick={() => setView('rates')}>
            Rates
            {ratesMissing && <span className="dot" title="Set your rates" />}
          </button>
        </nav>
        <div className="sidebar-foot">
          <div className="rate-chip">
            <span>KM rate</span>
            <b>{rates.km_rate || 0}</b>
          </div>
          <div className="rate-chip">
            <span>E rate</span>
            <b>{rates.e_rate || 0}</b>
          </div>
          <button className="link" onClick={() => supabase.auth.signOut()}>
            Sign out
          </button>
        </div>
      </aside>

      <main className="main">
        {ratesMissing && view !== 'rates' && (
          <div className="banner">
            Set your KM and E-meter rates first so expenses calculate correctly.{' '}
            <button className="link" onClick={() => setView('rates')}>
              Set rates
            </button>
          </div>
        )}
        {view === 'entry' && <Entry rates={rates} />}
        {view === 'report' && <Report rates={rates} />}
        {view === 'rates' && <Rates rates={rates} onSaved={loadRates} />}
      </main>
    </div>
  )
}
