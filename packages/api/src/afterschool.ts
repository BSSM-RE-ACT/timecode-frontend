/** 방과후 강좌 (백엔드 app/schemas/afterschool.py, 명세 14장) */

/** 방과후1 = 8·9교시, 방과후2 = 10·11교시 */
export const AFTERSCHOOL_BLOCKS = { 1: [8, 9], 2: [10, 11] } as const
export type BlockNumber = keyof typeof AFTERSCHOOL_BLOCKS
export const BLOCK_NUMBERS: readonly BlockNumber[] = [1, 2]

/** 그 교시가 든 방과후 묶음. 정규 교시면 null */
export function blockOf(period: number): BlockNumber | null {
  return BLOCK_NUMBERS.find((n) => AFTERSCHOOL_BLOCKS[n].some((p) => p === period)) ?? null
}

/** 묶음의 두 번째 교시. 두 교시는 내용이 같아서 표와 목록에는 첫 교시만 보여 준다 */
export const isBlockEnd = (period: number | null) => period === 9 || period === 11

/** 3 → '3교시', 8 → '방과후1' */
export function periodName(period: number) {
  const block = blockOf(period)
  return block ? `방과후${block}` : `${period}교시`
}

type Named = { id: number; name: string }

export type CourseSession = {
  /** 1=월 ~ 5=금 */
  weekday: number
  block: BlockNumber
  effective_from: string
  effective_to: string | null
  teachers: Named[]
  room: Named | null
}

export type SessionWrite = {
  weekday: number
  block: BlockNumber
  effective_from: string
  effective_to: string
  teacher_ids: number[]
  room_id: number | null
}
export type CourseWrite = {
  term_id: number
  name: string
  grade: number | null
  sessions: SessionWrite[]
}
/** 조회한 revision을 그대로 보낸다. 그사이 바뀌었으면 409 */
export type CourseUpdate = CourseWrite & { revision: string }

/** 휴강·보강·교실변경. 두 교시에 같은 변경이 함께 저장된다 */
export type BlockChangeCreate = {
  date: string
  block: BlockNumber
  group_id: number
  type: 'cancel' | 'substitute' | 'room'
  /** 팀티칭에서 빠지는 교사 */
  teacher_id?: number | null
  new_teacher_id?: number | null
  room_id?: number | null
  memo?: string | null
}

export type CourseRead = {
  /** 그룹 id. 시간표 조회의 groups에 넣는다 */
  id: number
  term_id: number
  name: string
  /** 비면 전 학년 */
  grade: number | null
  revision: string
  sessions: CourseSession[]
}
