import { useState } from 'react'
import { supabase } from '../supabaseClient'

export default function Rates({ rates, onSaved }) {
  const [kmRate, setKmRate] = useState(rates.km_rate ?? 0)
  const [eRate, setERate] = useState(rates.e_rate ?? 0)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    setMsg('')
    const { data: userRes } = await supabase.auth.getUser()
    const user_id = userRes.user.id
    const { error } = await supabase.from('settings').upsert({
      user_id,
      km_rate: parseFloat(kmRate) || 0,
      e_rate: parseFloat(eRate) || 0,
      updated_at: new Date().toISOString(),
    })
    setBusy(false)
    if (error) setMsg(error.message)
    else {
      setMsg('Rates saved.')
      onSaved?.()
    }
  }

  return (
    <div className="page">
      <h1>Rates</h1>
      <p className="muted">
        These are your master values. Battery expense uses the KM rate; electrical expense uses
        the E-meter rate.
      </p>

      <div className="card form">
        <label>KM meter unit value — cost per km</label>
        <input
          type="number"
          step="any"
          value={kmRate}
          onChange={(e) => setKmRate(e.target.value)}
        />

        <label>E meter unit value — cost per electric unit</label>
        <input
          type="number"
          step="any"
          value={eRate}
          onChange={(e) => setERate(e.target.value)}
        />

        <button className="primary" disabled={busy} onClick={save}>
          {busy ? 'Saving…' : 'Save rates'}
        </button>
        {msg && <p className="note">{msg}</p>}
      </div>
    </div>
  )
}
