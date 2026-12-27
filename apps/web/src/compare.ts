import type { GridDay, GridLesson } from './timetable-grid'

export type CompareSlot = {
  period: number
  a: GridLesson[]
  b: GridLesson[]
  /** 같은 시간에 같은 과목. 행사는 수업이 아니므로 뺀다 */
  same: boolean
  /** 둘 다 수업이 없는 시간 */
  free: boolean
}
export type CompareDay = {
  date: string
  /** 둘 다 하루 종일 수업이 없는 날(휴일 등). 빈 시간으로 세지 않는다 */
  off: boolean
  holiday?: string
  slots: CompareSlot[]
}

const LAST_PERIOD = 7

const held = (lessons: GridLesson[]) => lessons.filter(({ status }) => status !== 'cancelled')

const taught = (lessons: GridLesson[]) => held(lessons).filter(({ status }) => status !== 'event')

/** 두 시간표를 날짜·교시마다 짝짓는다. days는 같은 주를 조회한 결과다 */
export function compareDays(a: GridDay[], b: GridDay[]): CompareDay[] {
  const dates = [...new Set([...a, ...b].map(({ date }) => date))].sort()
  const lessonsOf = (days: GridDay[], date: string) =>
    days.find((day) => day.date === date)?.lessons ?? []

  return dates.flatMap((date) => {
    const lessonsA = lessonsOf(a, date)
    const lessonsB = lessonsOf(b, date)
    const all = [...lessonsA, ...lessonsB]
    const off = held(all).length === 0
    const weekday = new Date(date).getUTCDay()
    if (off && (weekday === 0 || weekday === 6)) return []

    const last = Math.max(LAST_PERIOD, ...all.map(({ period }) => period))
    const slots = Array.from({ length: last }, (_, index) => {
      const period = index + 1
      const slotA = lessonsA.filter((lesson) => lesson.period === period)
      const slotB = lessonsB.filter((lesson) => lesson.period === period)
      const subjects = new Set(taught(slotB).map(({ subject }) => subject))
      return {
        period,
        a: slotA,
        b: slotB,
        same: taught(slotA).some(({ subject }) => subject !== '' && subjects.has(subject)),
        free: held([...slotA, ...slotB]).length === 0,
      }
    })
    const holiday = [...a, ...b].find((day) => day.date === date && day.holiday)?.holiday
    return [{ date, off, holiday, slots }]
  })
}

export function countSlots(days: CompareDay[]) {
  const slots = days.filter(({ off }) => !off).flatMap((day) => day.slots)
  return {
    same: slots.filter(({ same }) => same).length,
    free: slots.filter(({ free }) => free).length,
  }
}
