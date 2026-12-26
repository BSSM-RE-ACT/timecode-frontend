const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

const parseDay = (date: string) => new Date(`${date}T00:00:00Z`)
const isoDay = (date: Date) => date.toISOString().slice(0, 10)

function shiftDays(date: Date, days: number) {
  const result = new Date(date)
  result.setUTCDate(result.getUTCDate() + days)
  return result
}

function mondayOf(date: Date) {
  const daysSinceMonday = (date.getUTCDay() + 6) % 7
  return shiftDays(date, -daysSinceMonday)
}

function supportedWeek(monday: Date) {
  return monday.getUTCFullYear() >= 1 && shiftDays(monday, 6).getUTCFullYear() <= 9999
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
  const monday = shiftDays(parseDay(week), direction * 7)
  return supportedWeek(monday) ? isoDay(monday) : null
}

export function weekLabel(week: string) {
  const friday = isoDay(shiftDays(parseDay(week), 4))
  const sameYear = week.slice(0, 4) === friday.slice(0, 4)
  const label = (day: string) => (sameYear ? day.slice(5) : day).replaceAll('-', '.')
  return `${label(week)} — ${label(friday)}`
}

const ORDINALS = ['첫째', '둘째', '셋째', '넷째', '다섯째']

/** '11월 셋째 주'. 두 달에 걸친 주는 목요일이 있는 달로 센다 */
export function monthWeekLabel(week: string) {
  const thursday = shiftDays(parseDay(week), 3)
  return `${thursday.getUTCMonth() + 1}월 ${ORDINALS[Math.ceil(thursday.getUTCDate() / 7) - 1]} 주`
}

export function addDays(date: string, days: number) {
  return isoDay(shiftDays(parseDay(date), days))
}

/** '11월 17일 화요일' */
export function fullDateLabel(date: string) {
  return `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일 ${weekdayLabel(date)}요일`
}

/** '11.18 수' */
export function shortDateLabel(date: string) {
  return `${date.slice(5).replace('-', '.')} ${weekdayLabel(date)}`
}

export function weekdayLabel(date: string) {
  return '일월화수목금토'[parseDay(date).getUTCDay()]
}
