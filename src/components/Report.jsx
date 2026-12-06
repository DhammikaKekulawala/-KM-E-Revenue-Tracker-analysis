import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { api, isAuthError } from '../lib/api'
import { derive, money, plain, readingCost, readingUnits, sumEntries } from '../lib/calc'
import { lastNDays, monthRange, prettyDate, shortDate, yearRange } from '../lib/dates'
import { useToast } from './Toast'
import { IconChevron, IconDownload, IconOpen } from './Icons'

const PRESETS = [
  { id: 'month', label: 'This month', range: () => monthRange(0) },
  { id: 'lastMonth', label: 'Last month', range: () => monthRange(-1) },
  { id: '7d', label: 'Last 7 days', range: () => lastNDays(7) },
  { id: '30d', label: 'Last 30 days', range: () => lastNDays(30) },
  { id: 'year', label: 'This year', range: () => yearRange() },
]

export default function Report({ kmRate, onOpenDay }) {
  const toast = useToast()
  const [[from, to], setRange] = useState(() => monthRange(0))
  const [preset, setPreset] = useState('month')
  const [rows, setRows] = useState([])
  const [loaded, setLoaded] = useState(null) // { from, to } the rows belong to
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [open, setOpen] = useState({})
  const req = useRef(0)

  const load = useCallback(async (f, t) => {
    const id = ++req.current
    if (!f || !t) return
    if (f > t) {
      setError('"From" date is after "To" date.')
      setRows([])
      setLoaded(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const data = await api('getReport', { from: f, to: t })
      if (id !== req.current) return
      setRows(data.entries)
      setLoaded({ from: f, to: t })
      setOpen({})
    } catch (e) {
      if (id !== req.current) return
      setError(isAuthError(e) ? 'Sign in again to load the report.' : e.message)
    } finally {
      if (id === req.current) setLoading(false)
    }
  }, [])

  // Auto-load whenever the range changes (small debounce while typing dates)
  useEffect(() => {
    const h = setTimeout(() => load(from, to), 250)
    return () => clearTimeout(h)
  }, [from, to, load])

  const pickPreset = (p) => {
    setPreset(p.id)
    setRange(p.range())
  }
  const setFrom = (v) => {
    setPreset('custom')
    setRange([v, to])
  }
  const setTo = (v) => {
    setPreset('custom')
    setRange([from, v])
  }

  const totals = sumEntries(rows, kmRate)
  const days = rows.length
  const allOpen = days > 0 && rows.every((e) => open[e.id])
  const toggle = (id) => setOpen((o) => ({ ...o, [id]: !o[id] }))
  const toggleAll = () => setOpen(allOpen ? {} : Object.fromEntries(rows.map((e) => [e.id, true])))

  const download = async () => {
    try {
      // Loaded on demand so the Excel library doesn't slow down the first page load
      const { exportToExcel } = await import('../lib/exportExcel')
      exportToExcel(rows, kmRate, loaded.from, loaded.to)
    } catch (e) {
      toast.error('Excel export failed: ' + e.message)
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Report</h1>
          <p className="page-sub">
            {loaded ? `${prettyDate(loaded.from)} – ${prettyDate(loaded.to)}` : 'Choose a date range'}
          </p>
        </div>
        <button className="btn primary" disabled={!days || loading || !loaded} onClick={download}>
          <IconDownload /> Download Excel
        </button>
      </div>

      <div className="card filters">
        <div className="chips" role="group" aria-label="Quick ranges">
          {PRESETS.map((p) => (
            <button key={p.id} className={'chip' + (preset === p.id ? ' on' : '')} onClick={() => pickPreset(p)}>
              {p.label}
            </button>
          ))}
        </div>
        <div className="range">
          <label>
            From
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label>
            To
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className={'summary' + (loading ? ' is-loading' : '')}>
        <SummaryCard label="Total earning" value={money(totals.earning)} />
        <SummaryCard
          label="Full expense"
          value={money(totals.full)}
          sub={`Battery ${plain(totals.battery)} · Electrical ${plain(totals.electrical)}`}
        />
        <SummaryCard
          label="Total revenue"
          value={money(totals.revenue)}
          tone={totals.revenue >= 0 ? 'pos' : 'neg'}
          sub={days ? `Avg ${money(totals.revenue / days)} / day` : ''}
        />
        <SummaryCard
          label="Days recorded"
          value={String(days)}
          sub={`${plain(totals.distance)} km · ${plain(totals.unit)} units`}
        />
      </div>

      <div className="card table-wrap">
        {loading && !rows.length ? (
          <div className="skeleton-list" aria-label="Loading">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="skeleton" />
            ))}
          </div>
        ) : days === 0 ? (
          <div className="empty">
            <p>No entries in this range.</p>
            <p className="muted small">Add a day from Daily entry, or choose another range.</p>
          </div>
        ) : (
          <>
            <div className="table-tools">
              <span className="muted small">Click a day to see its E-meter readings.</span>
              <button className="btn link sm" onClick={toggleAll}>
                {allOpen ? 'Collapse all' : 'Expand all'}
              </button>
            </div>
            <div className={'scroll-x' + (loading ? ' is-loading' : '')}>
              <table className="report">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th className="r">Distance</th>
                    <th className="r">Battery</th>
                    <th className="r">E rdgs</th>
                    <th className="r">Units</th>
                    <th className="r">Electrical</th>
                    <th className="r">Full exp.</th>
                    <th className="r">Earning</th>
                    <th className="r">Revenue</th>
                    <th aria-label="Open"></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((e) => {
                    const d = derive(e, kmRate)
                    const isOpen = !!open[e.id]
                    const rs = e.e_readings || []
                    return (
                      <Fragment key={e.id}>
                        <tr className={'row' + (isOpen ? ' open' : '')} onClick={() => toggle(e.id)}>
                          <td>
                            <span className="date-cell">
                              <IconChevron open={isOpen} />
                              {shortDate(e.entry_date)}
                            </span>
                          </td>
                          <td className="r mono">{plain(d.distance)}</td>
                          <td className="r mono">{plain(d.batteryExpense)}</td>
                          <td className="r mono">{d.readingCount}</td>
                          <td className="r mono">{plain(d.electricUnit)}</td>
                          <td className="r mono">{plain(d.electricalExpense)}</td>
                          <td className="r mono">{plain(d.fullExpense)}</td>
                          <td className="r mono">{plain(d.totalEarning)}</td>
                          <td className={'r mono strong ' + (d.totalRevenue >= 0 ? 'pos-t' : 'neg-t')}>{plain(d.totalRevenue)}</td>
                          <td className="r">
                            <button
                              className="icon-btn ghost sm"
                              title="Open in Daily entry"
                              aria-label={`Open ${prettyDate(e.entry_date)} in Daily entry`}
                              onClick={(ev) => {
                                ev.stopPropagation()
                                onOpenDay(e.entry_date)
                              }}
                            >
                              <IconOpen />
                            </button>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="detail">
                            <td colSpan={10}>
                              <div className="detail-inner">
                                <p className="detail-title">
                                  {prettyDate(e.entry_date)} · KM {plain(e.km_start)} → {plain(e.km_end)} @ {plain(d.kmRate)}/km
                                </p>
                                {rs.length === 0 ? (
                                  <p className="muted small">No E-meter readings for this day.</p>
                                ) : (
                                  <table className="sub">
                                    <thead>
                                      <tr>
                                        <th>#</th>
                                        <th className="r">Start</th>
                                        <th className="r">End</th>
                                        <th className="r">Units</th>
                                        <th className="r">E rate</th>
                                        <th className="r">Cost</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {rs.map((r, i) => (
                                        <tr key={i}>
                                          <td>{i + 1}</td>
                                          <td className="r mono">{plain(r.e_start)}</td>
                                          <td className="r mono">{plain(r.e_end)}</td>
                                          <td className="r mono">{plain(readingUnits(r))}</td>
                                          <td className="r mono">{plain(r.e_rate)}</td>
                                          <td className="r mono">{plain(readingCost(r))}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                    <tfoot>
                                      <tr>
                                        <td colSpan={3}>Total</td>
                                        <td className="r mono">{plain(d.electricUnit)}</td>
                                        <td></td>
                                        <td className="r mono">{plain(d.electricalExpense)}</td>
                                      </tr>
                                    </tfoot>
                                  </table>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td>Total</td>
                    <td className="r mono">{plain(totals.distance)}</td>
                    <td className="r mono">{plain(totals.battery)}</td>
                    <td className="r mono">{totals.readings}</td>
                    <td className="r mono">{plain(totals.unit)}</td>
                    <td className="r mono">{plain(totals.electrical)}</td>
                    <td className="r mono">{plain(totals.full)}</td>
                    <td className="r mono">{plain(totals.earning)}</td>
                    <td className={'r mono ' + (totals.revenue >= 0 ? 'pos-t' : 'neg-t')}>{plain(totals.revenue)}</td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function SummaryCard({ label, value, sub, tone }) {
  return (
    <div className={'sum-card' + (tone ? ' ' + tone : '')}>
      <span className="sum-label">{label}</span>
      <span className="sum-value mono">{value}</span>
      {sub && <span className="sum-sub">{sub}</span>}
    </div>
  )
}
