import type { BaseSlotRead, RoomsWrite } from '@timecode/api'
import { toRoom } from '../schedule/baseRooms'
import type { FormValues } from './ResourcePage'

/** 수업마다 교실이 달라 하나로 보여 줄 수 없을 때. 그대로 두면 바꾸지 않는다 */
export const MIXED = 'mixed'
const DAYS = ' 월화수목금'

/** 한 과목을 같은 학급·교사가 듣는 수업 묶음. 교실을 이 단위로 고른다 */
export type SubjectLesson = {
  key: string
  groupIds: number[]
  teacherIds: number[]
  slots: BaseSlotRead[]
  /** 교실 id, 홈교실이면 '', 섞여 있으면 MIXED */
  room: string
  /** 월3·4, 수1 */
  times: string
}

const roomOf = (slots: BaseSlotRead[]) => {
  const rooms = new Set(slots.map((s) => String(s.room_id ?? '')))
  return rooms.size === 1 ? [...rooms][0]! : MIXED
}

function timesOf(slots: BaseSlotRead[]) {
  const days = new Map<number, Set<number>>()
  for (const s of slots)
    days.set(s.weekday, (days.get(s.weekday) ?? new Set()).add(s.period_number))
  return [...days]
    .sort(([a], [b]) => a - b)
    .map(([day, periods]) => `${DAYS[day]}${[...periods].sort((a, b) => a - b).join('·')}`)
    .join(', ')
}

/** from 부터 있는 정규 수업만. 방과후는 방과후 강좌에서 바꾼다 */
export function lessonsOf(slots: BaseSlotRead[], subjectId: number, from: string): SubjectLesson[] {
  const byKey = new Map<string, BaseSlotRead[]>()
  for (const s of slots) {
    if (s.subject_id !== subjectId || s.period_number > 7) continue
    if (s.effective_to !== null && s.effective_to < from) continue
    const key = `${s.group_ids.join()}|${s.teacher_ids.join()}`
    byKey.set(key, [...(byKey.get(key) ?? []), s])
  }
  return [...byKey]
    .map(([key, list]) => ({
      key,
      groupIds: list[0]!.group_ids,
      teacherIds: list[0]!.teacher_ids,
      slots: list,
      room: roomOf(list),
      times: timesOf(list),
    }))
    .sort((a, b) => a.groupIds[0]! - b.groupIds[0]!)
}

/** 창을 연 때의 교실도 적어 둬서, 사람이 바꾼 것만 저장한다 */
export const roomField = (key: string) => `room:${key}`
const openedField = (key: string) => `opened:${key}`
export const roomValues = (lessons: SubjectLesson[]): FormValues =>
  Object.fromEntries(
    lessons.flatMap((l) => [
      [roomField(l.key), l.room],
      [openedField(l.key), l.room],
    ]),
  )

export const roomChanges = (lessons: SubjectLesson[], values: FormValues): RoomsWrite['slots'] =>
  lessons.flatMap((l) => {
    const room = values[roomField(l.key)]
    if (room === undefined || room === MIXED || room === values[openedField(l.key)]) return []
    return toRoom(l.slots, room ? Number(room) : null)
  })
