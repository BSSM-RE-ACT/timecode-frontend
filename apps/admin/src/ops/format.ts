const DATE_TIME = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function parts(date: Date) {
  return Object.fromEntries(DATE_TIME.formatToParts(date).map((p) => [p.type, p.value]))
}

/** 한국 시간 MM.DD HH:mm. 올해가 아니면 연도를 붙인다. */
export function formatDateTime(iso: string | null) {
  if (!iso) return '—'
  const p = parts(new Date(iso))
  const year = p.year === parts(new Date()).year ? '' : `${p.year}.`
  return `${year}${p.month}.${p.day} ${p.hour}:${p.minute}`
}

/** 한국 날짜 YYYY-MM-DD. daysAgo일 전 */
export function todayKst(daysAgo = 0) {
  const p = parts(new Date(Date.now() - daysAgo * 86_400_000))
  return `${p.year}-${p.month}-${p.day}`
}

export const isPast = (iso: string) => Date.parse(iso) <= Date.now()

export function formatSize(bytes: number | null) {
  if (bytes === null) return '—'
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`
  return `${(bytes / 1e6).toFixed(1)} MB`
}
