import { sessionFetch } from './auth'
import { readGridDays, readHoliday } from './timetable-grid'
import { WeeklyRequestError } from './timetable-targets'

export type Lesson = {
  period: number
  subject: string
  group: string
  room: string
  status: 'normal' | 'changed' | 'cancelled' | 'event'
}
export type LessonDay = { date: string; lessons: Lesson[]; holiday?: string }

function nameOf(value: unknown) {
  if (value === null) return ''
  if (typeof value === 'object' && 'name' in value && typeof value.name === 'string')
    return value.name
  throw new Error('시간표의 수업 정보가 올바르지 않아요.')
}
function readLesson(cell: unknown): Lesson {
  if (
    !cell ||
    typeof cell !== 'object' ||
    !('period_number' in cell) ||
    typeof cell.period_number !== 'number' ||
    !Number.isSafeInteger(cell.period_number) ||
    cell.period_number < 1 ||
    !('subject' in cell) ||
    !('group' in cell) ||
    !('room' in cell) ||
    !('status' in cell) ||
    (cell.status !== 'normal' &&
      cell.status !== 'changed' &&
      cell.status !== 'cancelled' &&
      cell.status !== 'event')
  ) {
    throw new Error('수업 형식이 올바르지 않아요.')
  }
  return {
    period: cell.period_number,
    subject: nameOf(cell.subject),
    room: nameOf(cell.room),
    group: nameOf(cell.group),
    status: cell.status,
  }
}

// 화면에 필요한 값만 남기고 교직원 명단과 변경 전 수업은 복사하지 않는다.
export function readLessonDays(data: unknown, week: string): LessonDay[] {
  if (!data || typeof data !== 'object' || !('days' in data) || !Array.isArray(data.days))
    throw new Error('시간표 형식이 올바르지 않아요.')
  const dates = new Set(
    Array.from({ length: 7 }, (_, i) => {
      const day = new Date(week)
      day.setUTCDate(day.getUTCDate() + i)
      return day.toISOString().slice(0, 10)
    }),
  )
  return data.days
    .map((day: unknown) => {
      if (
        !day ||
        typeof day !== 'object' ||
        !('date' in day) ||
        typeof day.date !== 'string' ||
        !dates.delete(day.date) ||
        !('cells' in day) ||
        !Array.isArray(day.cells)
      )
        throw new Error('조회한 주의 시간표가 올바르지 않아요.')
      return {
        date: day.date,
        holiday: readHoliday(day),
        lessons: day.cells.map(readLesson).sort((a, b) => a.period - b.period),
      }
    })
    .sort((a, b) => a.date.localeCompare(b.date))
}

export type Homeroom = { id: number; name: string }

/** 담임을 맡은 반. 담임이 아니면 null */
function readHomeroom({ homeroom }: { homeroom?: Partial<Homeroom> | null }): Homeroom | null {
  return typeof homeroom?.id === 'number' && typeof homeroom.name === 'string'
    ? { id: homeroom.id, name: homeroom.name }
    : null
}

/** 내 수업. 바뀐 칸에 원래 수업을 함께 보여 주려고 GridDay로 읽는다 (기기에 저장하지 않는다) */
export async function fetchMyLessons(week: string, signal: AbortSignal) {
  const params = new URLSearchParams({ week })
  const response = await sessionFetch('/api/timetable/me?' + params, { signal, cache: 'no-store' })
  if (!response.ok) throw new WeeklyRequestError(response.status)
  const data = await response.json()
  readLessonDays(data, week) // 응답 형식 검사
  return { days: readGridDays(data), homeroom: readHomeroom(data) }
}
