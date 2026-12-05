import { useEffect, useState } from 'react'
import { supabase } from '../supabaseClient'
import { derive, money, plain } from '../lib/calc'

const today = () => new Date().toISOString().slice(0, 10)
const blank = (date) => ({
  entry_date: date,
  km_start: '',
  km_end: '',
  e_start: '',
  e_end: '',
  total_earning: '',
})

export default function Entry({ rates }) {
  const [form, setForm] = useState(blank(today()))
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [existingId, setExistingId] = useState(null)

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  // When the date changes: load that day's entry if it exists, otherwise
  // prefill the start readings from the most recent previous entry.
  useEffect(() => {
    let active = true
    ;(async () => {
      setMsg('')
      const { data: existing } = await supabase
        .from('entries')
        .select('*')
        .eq('entry_date', form.entry_date)
        .maybeSingle()

      if (!active) return

      if (existing) {
        setExistingId(existing.id)
        setForm({
          entry_date: existing.entry_date,
          km_start: existing.km_start,
          km_end: existing.km_end,
          e_start: existing.e_start,
          e_end: existing.e_end,
          total_earning: existing.total_earning,
        })
        return
      }

      setExistingId(null)
      // Prefill starts from the latest entry before this date
      const { data: prev } = await supabase
        .from('entries')
        .select('km_end, e_end')
        .lt('entry_date', form.entry_date)
        .order('entry_date', { ascending: false })
        .limit(1)
        .maybeSingle()

      setForm((f) => ({
        ...f,
        km_start: prev ? prev.km_end : '',
        e_start: prev ? prev.e_end : '',
        km_end: '',
        e_end: '',
        total_earning: '',
      }))
    })()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.entry_date])

  const d = derive(form, rates.km_rate, rates.e_rate)
  const positive = d.totalRevenue >= 0

  const save = async () => {
    setBusy(true)
    setMsg('')
    const { data: userRes } = await supabase.auth.getUser()
    const payload = {
      user_id: userRes.user.id,
      entry_date: form.entry_date,
      km_start: parseFloat(form.km_start) || 0,
      km_end: parseFloat(form.km_end) || 0,
      e_start: parseFloat(form.e_start) || 0,
      e_end: parseFloat(form.e_end) || 0,
      total_earning: parseFloat(form.total_earning) || 0,
    }
    const { error } = await supabase
      .from('entries')
      .upsert(payload, { onConflict: 'user_id,entry_date' })
    setBusy(false)
    if (error) setMsg(error.message)
    else setMsg(existingId ? 'Entry updated.' : 'Entry saved.')
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Daily entry</h1>
        <div className="date-pick">
          <label>Date</label>
          <input type="date" value={form.entry_date} onChange={set('entry_date')} />
        </div>
      </div>

      <div className="entry-grid">
        <section className="card">
          <h2>KM reading</h2>
          <div className="two">
            <div>
              <label>Start value</label>
              <input type="number" step="any" value={form.km_start} onChange={set('km_start')} />
            </div>
            <div>
              <label>End value</label>
              <input type="number" step="any" value={form.km_end} onChange={set('km_end')} />
            </div>
          </div>
          <div className="readout-row">
            <span>Distance</span>
            <b className="mono">{plain(d.distance)} km</b>
          </div>
          <div className="readout-row">
            <span>Battery expense</span>
            <b className="mono">{money(d.batteryExpense)}</b>
          </div>
        </section>

        <section className="card">
          <h2>E-meter reading</h2>
          <div className="two">
            <div>
              <label>Start value</label>
              <input type="number" step="any" value={form.e_start} onChange={set('e_start')} />
            </div>
            <div>
              <label>End value</label>
              <input type="number" step="any" value={form.e_end} onChange={set('e_end')} />
            </div>
          </div>
          <div className="readout-row">
            <span>Electric unit</span>
            <b className="mono">{plain(d.electricUnit)}</b>
          </div>
          <div className="readout-row">
            <span>Electrical expense</span>
            <b className="mono">{money(d.electricalExpense)}</b>
          </div>
        </section>

        <section className="card">
          <h2>Earning</h2>
          <label>Total earning</label>
          <input
            type="number"
            step="any"
            value={form.total_earning}
            onChange={set('total_earning')}
          />
          <div className="readout-row">
            <span>Full expense</span>
            <b className="mono">{money(d.fullExpense)}</b>
          </div>
        </section>
      </div>

      {/* Signature: live net revenue readout */}
      <div className={positive ? 'readout pos' : 'readout neg'}>
        <span className="readout-label">Total revenue</span>
        <span className="readout-value mono">{money(d.totalRevenue)}</span>
        <span className="readout-sub">
          {plain(d.totalEarning)} earning − {plain(d.fullExpense)} expense
        </span>
      </div>

      <div className="actions">
        <button className="primary" disabled={busy} onClick={save}>
          {busy ? 'Saving…' : existingId ? 'Update entry' : 'Save entry'}
        </button>
        {msg && <span className="note inline">{msg}</span>}
      </div>
    </div>
  )
}
