/** 날짜는 전부 'YYYY-MM-DD' 문자열로 다룬다 (Asia/Seoul 기준 하루). */

const DAYS = ['일', '월', '화', '수', '목', '금', '토']
const parse = (s: string) => new Date(`${s}T00:00:00Z`)

export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

/** 한국 시각 08:40:00 */
export const timeNow = () => new Date().toLocaleTimeString('sv-SE', { timeZone: 'Asia/Seoul' })

export const addDays = (s: string, n: number) =>
  new Date(parse(s).getTime() + n * 86_400_000).toISOString().slice(0, 10)

/** 1=월 ~ 7=일 */
export const weekday = (s: string) => parse(s).getUTCDay() || 7

export const mondayOf = (s: string) => (s ? addDays(s, 1 - weekday(s)) : '')

/** 주말이면 다음 월요일 */
export const nextSchoolDay = (s: string) => (weekday(s) > 5 ? addDays(s, 8 - weekday(s)) : s)

export const dayName = (s: string) => DAYS[weekday(s) % 7]!

/** 11.18 수 */
export const shortDate = (s: string) => `${s.slice(5, 7)}.${s.slice(8, 10)} ${dayName(s)}`

/** ISO 시각 → 한국 시간 11.17 16:20 */
export function shortTime(iso: string) {
  const local = new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' })
  return `${local.slice(5, 7)}.${local.slice(8, 10)} ${local.slice(11, 16)}`
}

/** [5,6,7] → 5–7교시, [1,3] → 1, 3교시, [] → 종일 */
export function periodLabel(periods: number[]) {
  if (periods.length === 0) return '종일'
  const sorted = [...periods].sort((a, b) => a - b)
  const runs: [number, number][] = []
  for (const n of sorted) {
    const last = runs.at(-1)
    if (last && last[1] === n - 1) last[1] = n
    else runs.push([n, n])
  }
  return `${runs.map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(', ')}교시`
}
