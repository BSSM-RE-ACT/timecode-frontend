/** 기본 시간표 한 칸 (백엔드 app/schemas/base_slot.py BaseSlotRead) */
export type BaseSlotRead = {
  id: number
  version: number
  term_id: number
  /** 1=월 ~ 5=금 */
  weekday: number
  period_number: number
  subject_id: number
  /** 비면 학급 홈교실 */
  room_id: number | null
  effective_from: string
  effective_to: string | null
  group_ids: number[]
  teacher_ids: number[]
}

export type PlanSlot = Pick<
  BaseSlotRead,
  'weekday' | 'period_number' | 'subject_id' | 'room_id' | 'group_ids' | 'teacher_ids'
>

/** group_ids 학급의 정규 수업을 effective_from부터 lessons로 통째로 바꾼다 */
export type PlanWrite = {
  term_id: number
  effective_from: string
  group_ids: number[]
  lessons: PlanSlot[]
  /** 이번에 없어지거나 끝나는 칸. 그사이 바뀌었으면 409 */
  replaces: { id: number; version: number }[]
}
export type PlanSaved = { batch_id: number; created: number; replaced: number }

/** 고른 칸의 교실만 effective_from부터 매주 바꾼다. 지난 시간표는 그대로 남는다 */
export type RoomsWrite = {
  effective_from: string
  /** room_id 가 null 이면 학급 홈교실 */
  slots: { id: number; version: number; room_id: number | null }[]
}
export type RoomsSaved = { batch_id: number; changed: number }
