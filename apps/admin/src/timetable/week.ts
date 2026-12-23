import { addDays, dayName, mondayOf, today } from '../schedule/dates'

export const PERIODS = [1, 2, 3, 4, 5, 6, 7] as const

/** 주소의 ?week= 값을 그 주 월요일로. 없거나 잘못됐으면 이번 주 */
export function parseWeek(value: string | null) {
  const valid =
    value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  return mondayOf(valid ? value : today())
}

const monthDay = (date: string) => date.slice(5).replace('-', '.')
/** 11.16 – 11.20 */
export const weekLabel = (week: string) => `${monthDay(week)} – ${monthDay(addDays(week, 4))}`
/** 화 3교시 */
export const slotLabel = (date: string, period: number) => `${dayName(date)} ${period}교시`
