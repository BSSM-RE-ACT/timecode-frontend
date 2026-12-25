const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

const parseDay = (date: string) => new Date(`${date}T00:00:00Z`)
const isoDay = (date: Date) => date.toISOString().slice(0, 10)

function addDays(date: Date, days: number) {
  const result = new Date(date)
  result.setUTCDate(result.getUTCDate() + days)
  return result
}

function mondayOf(date: Date) {
  const daysSinceMonday = (date.getUTCDay() + 6) % 7
  return addDays(date, -daysSinceMonday)
}

function supportedWeek(monday: Date) {
  return monday.getUTCFullYear() >= 1 && addDays(monday, 6).getUTCFullYear() <= 9999
}

export function currentWeekStart() {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
  return isoDay(mondayOf(parseDay(today)))
}

export function parseWeek(value: string | null) {
  if (!value || !ISO_DATE.test(value)) return null

  const date = parseDay(value)
  if (Number.isNaN(date.getTime()) || isoDay(date) !== value) return null

  const monday = mondayOf(date)
  return supportedWeek(monday) ? isoDay(monday) : null
}

export function shiftWeek(week: string, direction: -1 | 1) {
  const monday = addDays(parseDay(week), direction * 7)
  return supportedWeek(monday) ? isoDay(monday) : null
}

export function weekLabel(week: string) {
  const friday = isoDay(addDays(parseDay(week), 4))
  const sameYear = week.slice(0, 4) === friday.slice(0, 4)
  const label = (day: string) => (sameYear ? day.slice(5) : day).replaceAll('-', '.')
  return `${label(week)} — ${label(friday)}`
}
