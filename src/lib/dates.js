// Date helpers that work in LOCAL time (Sri Lanka is UTC+5:30).
// Never use toISOString() for calendar dates — it converts to UTC and
// shifts the day before 05:30 local time.

const pad = (n) => String(n).padStart(2, '0')

export const toISODate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export const todayISO = () => toISODate(new Date())

export const parseISO = (s) => {
  const [y, m, d] = String(s).split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const addDays = (s, n) => {
  const d = parseISO(s)
  d.setDate(d.getDate() + n)
  return toISODate(d)
}

export const prettyDate = (s) =>
  parseISO(s).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

export const shortDate = (s) =>
  parseISO(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

// ---- report ranges: each returns [from, to]
export const monthRange = (offset = 0) => {
  const n = new Date()
  return [
    toISODate(new Date(n.getFullYear(), n.getMonth() + offset, 1)),
    toISODate(new Date(n.getFullYear(), n.getMonth() + offset + 1, 0)),
  ]
}

export const lastNDays = (count) => {
  const t = todayISO()
  return [addDays(t, -(count - 1)), t]
}

export const yearRange = () => {
  const y = new Date().getFullYear()
  return [`${y}-01-01`, `${y}-12-31`]
}
