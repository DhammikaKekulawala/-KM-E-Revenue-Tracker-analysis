// Core calculations. Pure functions so they are easy to reason about and reuse
// in both the entry screen (live preview) and the report.

const num = (v) => {
  const n = parseFloat(v)
  return Number.isFinite(n) ? n : 0
}

// KM reading:  distance = end - start
export const distance = (e) => num(e.km_end) - num(e.km_start)

// E meter reading:  electric unit = end - start
export const electricUnit = (e) => num(e.e_end) - num(e.e_start)

// Battery expense = distance * KM-meter unit rate
export const batteryExpense = (e, kmRate) => distance(e) * num(kmRate)

// Electrical expense = electric unit * E-meter unit rate
export const electricalExpense = (e, eRate) => electricUnit(e) * num(eRate)

// Full expense = battery expense + electrical expense
export const fullExpense = (e, kmRate, eRate) =>
  batteryExpense(e, kmRate) + electricalExpense(e, eRate)

// Total revenue = total earning - full expense
export const totalRevenue = (e, kmRate, eRate) =>
  num(e.total_earning) - fullExpense(e, kmRate, eRate)

// Returns every derived figure for one entry, given the current rates.
export const derive = (e, kmRate, eRate) => {
  const dist = distance(e)
  const unit = electricUnit(e)
  const battery = dist * num(kmRate)
  const electrical = unit * num(eRate)
  const full = battery + electrical
  return {
    distance: dist,
    electricUnit: unit,
    batteryExpense: battery,
    electricalExpense: electrical,
    fullExpense: full,
    totalEarning: num(e.total_earning),
    totalRevenue: num(e.total_earning) - full,
  }
}

// Money / number formatting for the UI (Sri Lankan rupees).
export const money = (v) =>
  'Rs ' +
  num(v).toLocaleString('en-LK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

export const plain = (v) =>
  num(v).toLocaleString('en-LK', { maximumFractionDigits: 2 })
