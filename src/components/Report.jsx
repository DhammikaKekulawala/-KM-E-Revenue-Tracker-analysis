import { useEffect, useState } from 'react'
import { supabase } from '../supabaseClient'
import { derive, money, plain } from '../lib/calc'
import { exportToExcel } from '../lib/exportExcel'

// First and last day of the current month, as yyyy-mm-dd
const monthStart = () => {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10)
}
const monthEnd = () => {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().slice(0, 10)
}

export default function Report({ rates }) {
  const [from, setFrom] = useState(monthStart())
  const [to, setTo] = useState(monthEnd())
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)

  const load = async () => {
    setLoading(true)
    const { data } = await supabase
      .from('entries')
      .select('*')
      .gte('entry_date', from)
      .lte('entry_date', to)
      .order('entry_date', { ascending: true })
    setRows(data || [])
    setLoading(false)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Column totals
  const totals = rows.reduce(
    (a, e) => {
      const d = derive(e, rates.km_rate, rates.e_rate)
      a.distance += d.distance
      a.battery += d.batteryExpense
      a.unit += d.electricUnit
      a.electrical += d.electricalExpense
      a.full += d.fullExpense
      a.earning += d.totalEarning
      a.revenue += d.totalRevenue
      return a
    },
    { distance: 0, battery: 0, unit: 0, electrical: 0, full: 0, earning: 0, revenue: 0 }
  )

  return (
    <div className="page">
      <div className="page-head">
        <h1>Report</h1>
        <button
          className="primary"
          disabled={!rows.length}
          onClick={() => exportToExcel(rows, rates.km_rate, rates.e_rate, from, to)}
        >
          Download Excel
        </button>
      </div>

      <div className="filters card">
        <div>
          <label>From</label>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label>To</label>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <button className="secondary" onClick={load}>
          Apply
        </button>
      </div>

      {/* Summary cards */}
      <div className="summary">
        <SummaryCard label="Total earning" value={money(totals.earning)} />
        <SummaryCard label="Full expense" value={money(totals.full)} />
        <SummaryCard
          label="Total revenue"
          value={money(totals.revenue)}
          tone={totals.revenue >= 0 ? 'pos' : 'neg'}
        />
      </div>

      <div className="table-wrap card">
        {loading ? (
          <p className="muted pad">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="muted pad">No entries in this range. Add one from Daily entry.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th className="r">Distance</th>
                <th className="r">Battery exp.</th>
                <th className="r">Elec. unit</th>
                <th className="r">Electrical exp.</th>
                <th className="r">Full exp.</th>
                <th className="r">Earning</th>
                <th className="r">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => {
                const d = derive(e, rates.km_rate, rates.e_rate)
                return (
                  <tr key={e.id}>
                    <td>{e.entry_date}</td>
                    <td className="r mono">{plain(d.distance)}</td>
                    <td className="r mono">{plain(d.batteryExpense)}</td>
                    <td className="r mono">{plain(d.electricUnit)}</td>
                    <td className="r mono">{plain(d.electricalExpense)}</td>
                    <td className="r mono">{plain(d.fullExpense)}</td>
                    <td className="r mono">{plain(d.totalEarning)}</td>
                    <td className={'r mono ' + (d.totalRevenue >= 0 ? 'pos-t' : 'neg-t')}>
                      {plain(d.totalRevenue)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                <td className="r mono">{plain(totals.distance)}</td>
                <td className="r mono">{plain(totals.battery)}</td>
                <td className="r mono">{plain(totals.unit)}</td>
                <td className="r mono">{plain(totals.electrical)}</td>
                <td className="r mono">{plain(totals.full)}</td>
                <td className="r mono">{plain(totals.earning)}</td>
                <td className={'r mono ' + (totals.revenue >= 0 ? 'pos-t' : 'neg-t')}>
                  {plain(totals.revenue)}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </div>
  )
}

function SummaryCard({ label, value, tone }) {
  return (
    <div className={'sum-card' + (tone ? ' ' + tone : '')}>
      <span className="sum-label">{label}</span>
      <span className="sum-value mono">{value}</span>
    </div>
  )
}
