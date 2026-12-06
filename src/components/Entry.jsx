import { useCallback, useEffect, useRef, useState } from 'react'
import { api, isAuthError } from '../lib/api'
import { derive, money, num, plain, readingCost, readingUnits } from '../lib/calc'
import { addDays, prettyDate, shortDate, todayISO } from '../lib/dates'
import { useToast } from './Toast'
import { NumField } from './Field'
import { IconLeft, IconPlus, IconRight, IconTrash, IconX } from './Icons'

// ---------- helpers ----------
const str = (v) => (v === null || v === undefined ? '' : String(v))
const filled = (v) => str(v).trim() !== ''

let keySeq = 0
const newReading = (e_start = '') => ({ key: ++keySeq, e_start: str(e_start), e_end: '', e_rate: '' })

const isBlankReading = (r) => !filled(r.e_start) && !filled(r.e_end) && !filled(r.e_rate)
const isCompleteReading = (r) => filled(r.e_start) && filled(r.e_end) && filled(r.e_rate)

// Comparable snapshot of what is on screen, to detect unsaved changes
const snapshot = (form, readings) =>
  JSON.stringify({
    f: [form.km_start, form.km_end, form.total_earning].map((v) => str(v).trim()),
    r: readings.filter((r) => !isBlankReading(r)).map((r) => [r.e_start, r.e_end, r.e_rate].map((v) => str(v).trim())),
  })

const EMPTY_FORM = { km_start: '', km_end: '', total_earning: '' }

export default function Entry({ kmRate, initialDate }) {
  const toast = useToast()
  const [date, setDate] = useState(initialDate || todayISO())
  const [form, setForm] = useState(EMPTY_FORM)
  const [readings, setReadings] = useState(() => [newReading()])
  const [entryKmRate, setEntryKmRate] = useState(null) // rate saved with this day (null = new day)
  const [baseline, setBaseline] = useState(snapshot(EMPTY_FORM, []))
  const [existing, setExisting] = useState(false)
  const [previous, setPrevious] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})
  const [focusKey, setFocusKey] = useState(null)
  const reqId = useRef(0)

  const dirty = !loading && !loadError && snapshot(form, readings) !== baseline

  // ---------- load a day ----------
  const applyDay = (entry, prev) => {
    let f, rs
    if (entry) {
      f = { km_start: str(entry.km_start), km_end: str(entry.km_end), total_earning: str(entry.total_earning) }
      rs = (entry.e_readings || []).map((r) => ({
        key: ++keySeq,
        e_start: str(r.e_start),
        e_end: str(r.e_end),
        e_rate: str(r.e_rate),
      }))
      if (!rs.length) rs = [newReading()]
    } else {
      f = { km_start: str(prev?.km_end), km_end: '', total_earning: '' }
      rs = [newReading(prev?.e_end)]
    }
    setForm(f)
    setReadings(rs)
    setBaseline(snapshot(f, rs))
    setExisting(!!entry)
    setEntryKmRate(entry ? entry.km_rate : null)
    setPrevious(prev || null)
    setErrors({})
  }

  const loadDay = useCallback(
    async (d) => {
      const id = ++reqId.current
      setLoading(true)
      setLoadError('')
      try {
        const data = await api('getDay', { date: d })
        if (id === reqId.current) applyDay(data.entry, data.previous)
      } catch (e) {
        if (id !== reqId.current) return
        setLoadError(e.message)
        if (!isAuthError(e)) toast.error(e.message)
      } finally {
        if (id === reqId.current) setLoading(false)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [toast]
  )

  useEffect(() => {
    loadDay(date)
  }, [date, loadDay])

  // Warn before closing the tab with unsaved changes
  useEffect(() => {
    if (!dirty) return
    const h = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  // Focus the "End" box of a newly added reading
  useEffect(() => {
    if (!focusKey) return
    document.getElementById(`r${focusKey}-e_end`)?.focus()
    setFocusKey(null)
  }, [focusKey])

  const changeDate = (d) => {
    if (!d || d === date) return
    if (dirty && !window.confirm(`You have unsaved changes for ${prettyDate(date)}. Discard them?`)) return
    setDate(d)
  }

  // ---------- editing ----------
  const clearErr = (k) =>
    setErrors((x) => {
      if (!x[k]) return x
      const rest = { ...x }
      delete rest[k]
      return rest
    })

  const setField = (k) => (e) => {
    const v = e.target.value
    setForm((f) => ({ ...f, [k]: v }))
    clearErr(k)
  }

  const setReading = (key, field) => (e) => {
    const v = e.target.value
    setReadings((rs) => rs.map((r) => (r.key === key ? { ...r, [field]: v } : r)))
    clearErr(`${key}.${field}`)
  }

  const addReading = () => {
    const r = newReading(readings.length ? readings[readings.length - 1].e_end : '')
    setReadings((rs) => [...rs, r])
    setFocusKey(r.key)
  }

  const removeReading = (key) =>
    setReadings((rs) => (rs.length > 1 ? rs.filter((r) => r.key !== key) : [newReading()]))

  // ---------- live preview (only fully typed values count) ----------
  const preview = {
    km_start: form.km_start,
    km_end: filled(form.km_end) ? form.km_end : form.km_start,
    km_rate: entryKmRate,
    total_earning: form.total_earning,
    e_readings: readings.filter(isCompleteReading),
  }
  const d = derive(preview, kmRate)
  const completeCount = readings.filter(isCompleteReading).length

  // ---------- validation ----------
  const validate = () => {
    const errs = {}
    const ks = filled(form.km_start)
    const ke = filled(form.km_end)
    if (ks && !ke) errs.km_end = 'Enter the end value'
    if (!ks && ke) errs.km_start = 'Enter the start value'
    if (ks && ke && num(form.km_end) < num(form.km_start)) errs.km_end = 'Must be ≥ start'
    if (filled(form.total_earning) && num(form.total_earning) < 0) errs.total_earning = 'Cannot be negative'
    readings.forEach((r) => {
      if (isBlankReading(r)) return
      ;['e_start', 'e_end', 'e_rate'].forEach((f) => {
        if (!filled(r[f])) errs[`${r.key}.${f}`] = 'Required'
      })
      if (filled(r.e_start) && filled(r.e_end) && num(r.e_end) < num(r.e_start)) errs[`${r.key}.e_end`] = 'Must be ≥ start'
      if (filled(r.e_rate) && num(r.e_rate) < 0) errs[`${r.key}.e_rate`] = 'Cannot be negative'
    })
    return errs
  }

  // ---------- save / delete ----------
  const save = async () => {
    if (saving || loading || loadError) return
    const errs = validate()
    setErrors(errs)
    if (Object.keys(errs).length) {
      toast.error('Please fix the highlighted fields.')
      setTimeout(() => document.querySelector('.has-error input')?.focus(), 0)
      return
    }
    const nothing = !filled(form.km_start) && !filled(form.total_earning) && readings.every(isBlankReading)
    if (nothing) {
      toast.info('Nothing to save yet — enter readings or earning first.')
      return
    }

    const id = reqId.current
    setSaving(true)
    try {
      const saved = await api('saveDay', {
        entry_date: date,
        km_start: num(form.km_start),
        km_end: num(form.km_end),
        total_earning: num(form.total_earning),
        readings: readings
          .filter((r) => !isBlankReading(r))
          .map((r) => ({ e_start: num(r.e_start), e_end: num(r.e_end), e_rate: num(r.e_rate) })),
      })
      if (id === reqId.current) applyDay(saved, previous)
      toast.success(`${existing ? 'Updated' : 'Saved'} ${prettyDate(date)}`)
    } catch (e) {
      if (!isAuthError(e)) toast.error(e.message)
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!window.confirm(`Delete the entry for ${prettyDate(date)}? This cannot be undone.`)) return
    setSaving(true)
    try {
      await api('deleteDay', { date })
      toast.success(`Deleted ${prettyDate(date)}`)
      await loadDay(date)
    } catch (e) {
      if (!isAuthError(e)) toast.error(e.message)
    } finally {
      setSaving(false)
    }
  }

  // Ctrl/Cmd + S saves
  const saveRef = useRef(save)
  saveRef.current = save
  useEffect(() => {
    const h = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        saveRef.current()
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  // ---------- render ----------
  const isToday = date === todayISO()
  const status = loading
    ? { cls: 'muted', text: 'Loading…' }
    : loadError
      ? { cls: 'neg', text: 'Not loaded' }
      : dirty
        ? { cls: 'warn', text: 'Unsaved changes' }
        : existing
          ? { cls: 'ok', text: 'Saved' }
          : { cls: 'muted', text: 'New day' }

  // Hint when a reading does not continue from the previous one
  const gapHint = (r, i) => {
    if (!filled(r.e_start)) return ''
    if (i > 0) {
      const p = readings[i - 1]
      return filled(p.e_end) && num(p.e_end) !== num(r.e_start) ? `Previous reading ended at ${plain(p.e_end)}` : ''
    }
    if (!existing && previous?.e_end !== null && previous?.e_end !== undefined && num(previous.e_end) !== num(r.e_start)) {
      return `Last reading on ${shortDate(previous.entry_date)} ended at ${plain(previous.e_end)}`
    }
    return ''
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Daily entry</h1>
          <p className="page-sub">
            {prettyDate(date)} {isToday && <span className="tag">Today</span>}
          </p>
        </div>
        <div className="date-nav">
          <button className="icon-btn" aria-label="Previous day" title="Previous day" onClick={() => changeDate(addDays(date, -1))}>
            <IconLeft />
          </button>
          <input type="date" value={date} aria-label="Date" onChange={(e) => changeDate(e.target.value)} />
          <button className="icon-btn" aria-label="Next day" title="Next day" onClick={() => changeDate(addDays(date, 1))}>
            <IconRight />
          </button>
          {!isToday && (
            <button className="btn ghost sm" onClick={() => changeDate(todayISO())}>
              Today
            </button>
          )}
        </div>
      </div>

      {loadError && !loading ? (
        <div className="card empty">
          <p>Couldn’t load {prettyDate(date)}.</p>
          <p className="muted small">{loadError}</p>
          <button className="btn secondary" onClick={() => loadDay(date)}>
            Try again
          </button>
        </div>
      ) : (
        <div className={'entry-layout' + (loading ? ' is-loading' : '')} aria-busy={loading}>
          <div className="entry-main">
            {/* KM */}
            <section className="card">
              <div className="card-head">
                <h2>KM reading</h2>
                {!existing && previous && <span className="hint">Start from {shortDate(previous.entry_date)}</span>}
              </div>
              <div className="two">
                <NumField id="km_start" label="Start value" value={form.km_start} onChange={setField('km_start')} error={errors.km_start} suffix="km" />
                <NumField id="km_end" label="End value" value={form.km_end} onChange={setField('km_end')} error={errors.km_end} suffix="km" />
              </div>
              <div className="stat-row">
                <span>Distance</span>
                <b className="mono">{plain(d.distance)} km</b>
              </div>
              <div className="stat-row">
                <span>
                  Battery expense <small className="muted">@ {plain(d.kmRate)}/km{entryKmRate !== null && ' (saved with this day)'}</small>
                </span>
                <b className="mono">{money(d.batteryExpense)}</b>
              </div>
            </section>

            {/* E-meter */}
            <section className="card">
              <div className="card-head">
                <h2>E-meter readings</h2>
                <span className="hint">
                  {completeCount} of {readings.length} complete
                </span>
              </div>

              <div className="readings">
                {readings.map((r, i) => {
                  const ok = isCompleteReading(r)
                  const hint = gapHint(r, i)
                  return (
                    <div className="reading" key={r.key}>
                      <span className="reading-n" aria-hidden>
                        {i + 1}
                      </span>
                      <NumField id={`r${r.key}-e_start`} label="Start" value={r.e_start} onChange={setReading(r.key, 'e_start')} error={errors[`${r.key}.e_start`]} />
                      <NumField id={`r${r.key}-e_end`} label="End" value={r.e_end} onChange={setReading(r.key, 'e_end')} error={errors[`${r.key}.e_end`]} />
                      <NumField id={`r${r.key}-e_rate`} label="E rate" value={r.e_rate} onChange={setReading(r.key, 'e_rate')} error={errors[`${r.key}.e_rate`]} suffix="Rs" />
                      <div className="reading-cost">
                        {ok ? (
                          <>
                            <b className="mono">{money(readingCost(r))}</b>
                            <small className="mono">
                              {plain(readingUnits(r))} u × {plain(r.e_rate)}
                            </small>
                          </>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </div>
                      <button
                        className="icon-btn ghost remove"
                        aria-label={`Remove reading ${i + 1}`}
                        title="Remove reading"
                        onClick={() => removeReading(r.key)}
                      >
                        <IconX />
                      </button>
                      {hint && <p className="reading-hint">{hint}</p>}
                    </div>
                  )
                })}
              </div>

              <button className="btn ghost add-row" onClick={addReading}>
                <IconPlus /> Add E-meter reading
              </button>

              <div className="stat-row">
                <span>Electric units</span>
                <b className="mono">{plain(d.electricUnit)}</b>
              </div>
              <div className="stat-row">
                <span>Electrical expense</span>
                <b className="mono">{money(d.electricalExpense)}</b>
              </div>
            </section>

            {/* Earning */}
            <section className="card">
              <h2>Earning</h2>
              <NumField
                id="total_earning"
                label="Total earning"
                value={form.total_earning}
                onChange={setField('total_earning')}
                error={errors.total_earning}
                suffix="Rs"
              />
            </section>
          </div>

          {/* Revenue summary */}
          <aside className="entry-side">
            <div className={'readout ' + (d.totalRevenue >= 0 ? 'pos' : 'neg')}>
              <span className="readout-label">Total revenue</span>
              <span className="readout-value mono">{money(d.totalRevenue)}</span>
              <dl className="breakdown">
                <div>
                  <dt>Earning</dt>
                  <dd className="mono">{money(d.totalEarning)}</dd>
                </div>
                <div>
                  <dt>− Battery</dt>
                  <dd className="mono">{money(d.batteryExpense)}</dd>
                </div>
                <div>
                  <dt>− Electrical</dt>
                  <dd className="mono">{money(d.electricalExpense)}</dd>
                </div>
                <div className="total">
                  <dt>Full expense</dt>
                  <dd className="mono">{money(d.fullExpense)}</dd>
                </div>
              </dl>
            </div>
            <p className="kbd-hint muted small">
              Tip: press <kbd>Ctrl</kbd> + <kbd>S</kbd> to save.
            </p>
          </aside>
        </div>
      )}

      <div className="save-bar">
        <span className={'status ' + status.cls}>
          <span className="status-dot" />
          {status.text}
        </span>
        <div className="save-actions">
          {existing && (
            <button className="btn danger-ghost" onClick={remove} disabled={saving || loading}>
              <IconTrash /> <span className="hide-sm">Delete</span>
            </button>
          )}
          <button className="btn primary" onClick={save} disabled={saving || loading || !!loadError || (existing && !dirty)}>
            {saving ? 'Saving…' : existing ? 'Update entry' : 'Save entry'}
          </button>
        </div>
      </div>
    </div>
  )
}
