import * as XLSX from 'xlsx'
import { derive, num, readingUnits, readingCost, sortedReadings, sumEntries } from './calc'

const round2 = (n) => Math.round(n * 100) / 100

// Builds an .xlsx file from the given entries and downloads it in the browser.
// Sheet 1 "Revenue"    — one row per day + totals row
// Sheet 2 "E readings" — every E-meter reading with its own rate
export function exportToExcel(entries, kmRate, fromDate, toDate) {
  // ---- Sheet 1: daily summary
  const rows = entries.map((e) => {
    const d = derive(e, kmRate)
    return {
      Date: e.entry_date,
      'KM start': num(e.km_start),
      'KM end': num(e.km_end),
      Distance: d.distance,
      'KM rate': d.kmRate,
      'Battery expense': round2(d.batteryExpense),
      'E readings': d.readingCount,
      'Electric unit': d.electricUnit,
      'Electrical expense': round2(d.electricalExpense),
      'Full expense': round2(d.fullExpense),
      'Total earning': round2(d.totalEarning),
      'Total revenue': round2(d.totalRevenue),
    }
  })

  const t = sumEntries(entries, kmRate)
  rows.push({
    Date: 'TOTAL',
    'KM start': '',
    'KM end': '',
    Distance: t.distance,
    'KM rate': '',
    'Battery expense': round2(t.battery),
    'E readings': t.readings,
    'Electric unit': t.unit,
    'Electrical expense': round2(t.electrical),
    'Full expense': round2(t.full),
    'Total earning': round2(t.earning),
    'Total revenue': round2(t.revenue),
  })

  const ws = XLSX.utils.json_to_sheet(rows)
  ws['!cols'] = new Array(12).fill({ wch: 15 })

  // ---- Sheet 2: E-meter reading detail
  const detail = []
  entries.forEach((e) => {
    sortedReadings(e).forEach((r, i) => {
      detail.push({
        Date: e.entry_date,
        '#': i + 1,
        'E start': num(r.e_start),
        'E end': num(r.e_end),
        Units: readingUnits(r),
        'E rate': num(r.e_rate),
        Cost: round2(readingCost(r)),
      })
    })
  })
  detail.push({
    Date: 'TOTAL',
    '#': '',
    'E start': '',
    'E end': '',
    Units: t.unit,
    'E rate': '',
    Cost: round2(t.electrical),
  })
  const ws2 = XLSX.utils.json_to_sheet(detail)
  ws2['!cols'] = new Array(7).fill({ wch: 13 })

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Revenue')
  XLSX.utils.book_append_sheet(wb, ws2, 'E readings')

  XLSX.writeFile(wb, `revenue_${fromDate}_to_${toDate}.xlsx`)
}
