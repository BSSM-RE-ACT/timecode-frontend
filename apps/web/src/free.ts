import {
  AFTERSCHOOL_BLOCKS,
  blockOf,
  type FreeRoomsRead,
  type FreeTeachersRead,
} from '@timecode/api'
import { sessionFetch } from './auth'
import type { Period } from './timetable-grid'
import { WeeklyRequestError } from './timetable-targets'

export type FreeKind = 'teachers' | 'rooms'
type FreeRow = { id: number; name: string; detail: string }
export type FreeDay = { dayOff: boolean; periods: { number: number; rows: FreeRow[] }[] }

/** 교시마다 수업이 없는 선생님·특별실. 로그인한 교직원만 볼 수 있고 기기에 저장하지 않는다 */
export async function fetchFree(
  kind: FreeKind,
  date: string,
  signal: AbortSignal,
): Promise<FreeDay> {
  const response = await sessionFetch(`/api/free/${kind}?${new URLSearchParams({ date })}`, {
    signal,
    cache: 'no-store',
  })
  if (!response.ok) throw new WeeklyRequestError(response.status)
  return kind === 'teachers'
    ? readTeachers(await response.json())
    : readRooms(await response.json())
}

export const readTeachers = ({ day_off, periods }: FreeTeachersRead): FreeDay => ({
  dayOff: day_off,
  periods: periods.map(({ period_number, teachers }) => ({
    number: period_number,
    rows: teachers.map(({ id, name, subjects, day_hours }) => ({
      id,
      name,
      detail: [...subjects, `이날 ${day_hours}시간`].join(' · '),
    })),
  })),
})

const readRooms = ({ day_off, periods }: FreeRoomsRead): FreeDay => ({
  dayOff: day_off,
  periods: periods.map(({ period_number, rooms }) => ({
    number: period_number,
    rows: rooms.map(({ id, name }) => ({ id, name, detail: '' })),
  })),
})

/** 처음 보여 줄 교시: 오늘이면 지금이나 다음 교시, 아니면 1교시. 방과후는 묶음의 첫 교시 */
export function firstPeriod(periods: Period[], time: string | null) {
  const number = (time !== null && periods.find(({ end }) => time < end)?.number) || 1
  const block = blockOf(number)
  return block ? AFTERSCHOOL_BLOCKS[block][0] : number
}
