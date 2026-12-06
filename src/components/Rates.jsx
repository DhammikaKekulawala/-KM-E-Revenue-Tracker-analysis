import { useEffect, useState } from 'react'
import { api, isAuthError } from '../lib/api'
import { money, num, plain } from '../lib/calc'
import { useToast } from './Toast'
import { NumField } from './Field'

export default function Rates({ settings, onSaved }) {
  const toast = useToast()
  const [kmRate, setKmRate] = useState(settings ? String(settings.km_rate) : '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  // Fill the field when the saved rate arrives after this screen opened
  useEffect(() => {
    if (settings) setKmRate(String(settings.km_rate))
  }, [settings])

  const dirty = settings && kmRate.trim() !== String(settings.km_rate)

  const save = async () => {
    const v = kmRate.trim()
    if (v === '' || !Number.isFinite(Number(v)) || Number(v) < 0) {
      setError('Enter a number of 0 or more')
      return
    }
    setError('')
    setSaving(true)
    try {
      const s = await api('saveSettings', { km_rate: Number(v) })
      onSaved(s)
      toast.success('KM rate saved')
    } catch (e) {
      if (!isAuthError(e)) toast.error(e.message)
    } finally {
      setSaving(false)
    }
  }

  const updated = settings?.updated_at ? new Date(settings.updated_at).toLocaleString('en-GB') : ''

  return (
    <div className="page narrow">
      <div className="page-head">
        <div>
          <h1>Rates</h1>
          <p className="page-sub">Master value used for battery expense.</p>
        </div>
      </div>

      <section className="card">
        <h2>KM meter rate</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <NumField
            id="km_rate"
            label="Cost per km"
            value={kmRate}
            onChange={(e) => {
              setKmRate(e.target.value)
              setError('')
            }}
            error={error}
            suffix="Rs / km"
            placeholder={settings ? '' : 'Loading…'}
          />
          <p className="muted small example">
            Example: 100 km × {plain(num(kmRate))} = <b>{money(100 * num(kmRate))}</b> battery expense
          </p>
          <div className="form-actions">
            <button className="btn primary" type="submit" disabled={saving || !settings || !dirty}>
              {saving ? 'Saving…' : 'Save KM rate'}
            </button>
            {updated && <span className="muted small">Last updated {updated}</span>}
          </div>
        </form>
      </section>

      <section className="card info">
        <h2>How rates work</h2>
        <ul>
          <li>
            <b>New days</b> use the current KM rate. Each day <b>keeps the rate it was saved with</b>, so changing the
            rate here never changes past days.
          </li>
          <li>
            <b>E-meter rates</b> are entered with each E-meter reading on Daily entry, because the price can change
            during the day.
          </li>
        </ul>
      </section>
    </div>
  )
}
