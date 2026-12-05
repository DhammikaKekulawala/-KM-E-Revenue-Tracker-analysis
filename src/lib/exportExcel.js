import * as XLSX from 'xlsx'
import { derive } from './calc'

// Builds an .xlsx file from the given entries and downloads it in the browser.
// No server needed — this runs entirely on the client.
export function exportToExcel(entries, kmRate, eRate, fromDate, toDate) {
  const rows = entries.map((e) => {
    const d = derive(e, kmRate, eRate)
    return {
      Date: e.entry_date,
      'KM start': Number(e.km_start),
      'KM end': Number(e.km_end),
      Distance: d.distance,
      'Battery expense': round2(d.batteryExpense),
      'E start': Number(e.e_start),
      'E end': Number(e.e_end),
      'Electric unit': d.electricUnit,
      'Electrical expense': round2(d.electricalExpense),
      'Full expense': round2(d.fullExpense),
      'Total earning': round2(d.totalEarning),
      'Total revenue': round2(d.totalRevenue),
    }
  })

  // Totals row
  const totals = entries.reduce(
    (acc, e) => {
      const d = derive(e, kmRate, eRate)
      acc.distance += d.distance
      acc.battery += d.batteryExpense
      acc.unit += d.electricUnit
      acc.electrical += d.electricalExpense
      acc.full += d.fullExpense
      acc.earning += d.totalEarning
      acc.revenue += d.totalRevenue
      return acc
    },
    { distance: 0, battery: 0, unit: 0, electrical: 0, full: 0, earning: 0, revenue: 0 }
  )

  rows.push({
    Date: 'TOTAL',
    'KM start': '',
    'KM end': '',
    Distance: totals.distance,
    'Battery expense': round2(totals.battery),
    'E start': '',
    'E end': '',
    'Electric unit': totals.unit,
    'Electrical expense': round2(totals.electrical),
    'Full expense': round2(totals.full),
    'Total earning': round2(totals.earning),
    'Total revenue': round2(totals.revenue),
  })

  const ws = XLSX.utils.json_to_sheet(rows)
  ws['!cols'] = new Array(12).fill({ wch: 15 })

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Revenue')

  const name = `revenue_${fromDate}_to_${toDate}.xlsx`
  XLSX.writeFile(wb, name)
}

const round2 = (n) => Math.round(n * 100) / 100
