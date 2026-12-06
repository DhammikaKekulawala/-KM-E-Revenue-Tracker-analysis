// Core calculations. Pure functions so they are easy to reason about and reuse
// in the entry screen (live preview), the report and the Excel export.
//
// An entry looks like:
//   { km_start, km_end, total_earning,
//     e_readings: [ { e_start, e_end, e_rate }, ... ] }
//
// E-meter: a day can have several readings, each with its own rate:
//   120 -> 130 @ 100 = 1000
//   130 -> 140 @ 120 = 1200
//   140 -> 150 @  90 =  900
//   electrical expense = 3100

export const num = (v) => {
  const n = parseFloat(v)
  return Number.isFinite(n) ? n : 0
}

// KM reading:  distance = end - start
export const distance = (e) => num(e.km_end) - num(e.km_start)

// One E-meter reading
export const readingUnits = (r) => num(r.e_end) - num(r.e_start)
export const readingCost = (r) => readingUnits(r) * num(r.e_rate)

// Readings sorted by their order within the day
export const sortedReadings = (e) =>
  [...(e.e_readings || [])].sort((a, b) => num(a.seq) - num(b.seq))

// Electric unit = sum of (end - start) over every reading of the day
export const electricUnit = (e) =>
  (e.e_readings || []).reduce((sum, r) => sum + readingUnits(r), 0)

// Electrical expense = sum of (units x rate) over every reading of the day
export const electricalExpense = (e) =>
  (e.e_readings || []).reduce((sum, r) => sum + readingCost(r), 0)

// KM rate for a day: the rate saved with that day (so history never changes),
// or the current rate when the day has none yet (new day / imported data).
export const entryKmRate = (e, currentKmRate) =>
  e.km_rate === null || e.km_rate === undefined || e.km_rate === '' ? num(currentKmRate) : num(e.km_rate)

// Battery expense = distance * KM-meter unit rate
export const batteryExpense = (e, kmRate) => distance(e) * entryKmRate(e, kmRate)

// Full expense = battery expense + electrical expense
export const fullExpense = (e, kmRate) => batteryExpense(e, kmRate) + electricalExpense(e)

// Total revenue = total earning - full expense
export const totalRevenue = (e, kmRate) => num(e.total_earning) - fullExpense(e, kmRate)

// Returns every derived figure for one entry.
// kmRate = the CURRENT rate, used only when the entry has no saved km_rate.
export const derive = (e, kmRate) => {
  const dist = distance(e)
  const rate = entryKmRate(e, kmRate)
  const battery = dist * rate
  const unit = electricUnit(e)
  const electrical = electricalExpense(e)
  const full = battery + electrical
  return {
    distance: dist,
    kmRate: rate,
    electricUnit: unit,
    readingCount: (e.e_readings || []).length,
    batteryExpense: battery,
    electricalExpense: electrical,
    fullExpense: full,
    totalEarning: num(e.total_earning),
    totalRevenue: num(e.total_earning) - full,
  }
}

// Sums derived figures over many entries (report + Excel totals row).
export const sumEntries = (entries, kmRate) =>
  entries.reduce(
    (a, e) => {
      const d = derive(e, kmRate)
      a.distance += d.distance
      a.battery += d.batteryExpense
      a.unit += d.electricUnit
      a.readings += d.readingCount
      a.electrical += d.electricalExpense
      a.full += d.fullExpense
      a.earning += d.totalEarning
      a.revenue += d.totalRevenue
      return a
    },
    { distance: 0, battery: 0, unit: 0, readings: 0, electrical: 0, full: 0, earning: 0, revenue: 0 }
  )

// Money / number formatting for the UI (Sri Lankan rupees).
export const money = (v) =>
  'Rs ' +
  num(v).toLocaleString('en-LK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

export const plain = (v) => num(v).toLocaleString('en-LK', { maximumFractionDigits: 2 })
