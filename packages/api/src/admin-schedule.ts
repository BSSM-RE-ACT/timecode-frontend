/**
 * 관리자 시간표 편집 API 타입. 백엔드 app/schemas/*.py 와 같은 모양이다.
 */

export type ChangeScope = 'all' | 'group' | 'teacher'
export type ChangeType = 'swap' | 'substitute' | 'cancel' | 'room' | 'event'
export type WriteSource = 'web' | 'mcp'
export type CellStatus = 'normal' | 'changed' | 'cancelled' | 'event'

export type LessonRead = {
  subject_id: number | null
  teacher_ids: number[]
  room_id: number | null
}

export type BoardCell = LessonRead & {
  period_number: number
  group_id: number
  status: CellStatus
  /** 기본 시간표의 수업. 원래 없던 수업이면 null */
  base: LessonRead | null
  locked: boolean
  change_ids: number[]
  memo: string | null
  /** 칸의 내용이 바뀌면 달라진다. 교체를 저장할 때 그대로 보낸다 */
  version: string
}

export type BoardDay = { date: string; day_off: boolean; cells: BoardCell[] }

export type BoardRead = {
  teachers: { id: number; name: string }[]
  groups: {
    id: number
    code: string
    name: string
    /** afterschool = 방과후 강좌. 그 주에 열리는 것만 온다 */
    type: 'class' | 'major' | 'elective' | 'afterschool'
    /** 강좌는 전 학년이면 null */
    grade: number | null
    parent_ids: number[]
  }[]
  rooms: { id: number; name: string; is_special: boolean }[]
  subjects: { id: number; name: string }[]
  /** 월~금 */
  days: BoardDay[]
}

export type ChangeCreate = {
  date: string
  /** 비면 종일 */
  period_number?: number | null
  scope: ChangeScope
  group_id?: number | null
  teacher_id?: number | null
  type: ChangeType
  subject_id?: number | null
  new_teacher_id?: number | null
  /** 교체한 수업을 여럿이 가르치면 new_teacher_id 말고 나머지 교사 */
  co_teacher_ids?: number[]
  room_id?: number | null
  swap_pair_id?: string | null
  memo?: string | null
}

export type ChangeRead = Required<ChangeCreate> & {
  id: number
  version: number
  created_by: number
  source: WriteSource
  created_at: string
  updated_at: string
}

export type CellRef = { date: string; period_number: number; group_id: number }
export type CellSwap = { source: CellRef; target: CellRef; memo?: string | null }

/** 칸이 아예 없는 자리의 version */
export const EMPTY_CELL = 'empty'
export type VersionedCellRef = CellRef & { version: string }
export type SwapStep = { source: VersionedCellRef; target: VersionedCellRef }
/** 차례로 적용하고 마지막 결과만 검사한다. 하나라도 안 되면 전부 저장하지 않는다 */
export type SwapBatch = { swaps: SwapStep[]; memo?: string | null }
export type SwapTarget = VersionedCellRef & {
  /** move는 빈 칸으로 옮기는 것 */
  kind: 'swap' | 'move'
  ok: boolean
  reason: string | null
}
export type SwapCandidates = {
  source: VersionedCellRef
  /** 그 주 같은 학급의 모든 칸. 휴일과 그날 교시표에 없는 교시는 빠진다 */
  targets: SwapTarget[]
  /** 다른 칸을 거치는 2단계 교체. steps를 그대로 저장하면 된다 */
  chains: { steps: SwapStep[] }[]
}

export type IssueCode =
  'teacher_double' | 'room_double' | 'group_double' | 'slot_locked' | 'no_effect' | 'swap_unpaired'

export type IssueRead = {
  code: IssueCode
  severity: 'error' | 'warning'
  date: string
  period_number: number | null
  message: string
  group_ids: number[]
  teacher_id: number | null
  room_id: number | null
  change_ids: number[]
}

export type ChangeBatchRead = { changes: ChangeRead[]; warnings: IssueRead[] }
export type ChangeValidation = { ok: boolean; conflicts: IssueRead[]; warnings: IssueRead[] }

export type FreeTeachersRead = {
  date: string
  day_off: boolean
  periods: {
    period_number: number
    teachers: { id: number; name: string; subjects: string[]; day_hours: number }[]
  }[]
}
export type FreeRoomsRead = {
  date: string
  day_off: boolean
  periods: { period_number: number; rooms: { id: number; name: string }[] }[]
}

/** change_logs 한 줄 + 화면에 필요한 user_name·can_revert. 업로드(batch) 로그는 빠진다. */
export type LogRead = {
  id: number
  entity: string
  entity_id: number
  action: 'create' | 'update' | 'delete'
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  user_id: number
  user_name: string
  source: WriteSource
  created_at: string
  /** 이미 되돌렸거나 그 뒤에 다시 수정됐으면 false */
  can_revert: boolean
}

/** 커밋된 엑셀 업로드 1건 (import_batches) */
export type ImportBatchRead = {
  id: number
  user_name: string
  source: WriteSource
  row_counts: Record<string, number>
  committed_at: string
  reverted_at: string | null
}

export type LockCreate = {
  date?: string | null
  /** 1=월 ~ 5=금 */
  weekday?: number | null
  period_number: number
  group_id?: number | null
  teacher_id?: number | null
  room_id?: number | null
  reason?: string | null
}
export type LockRead = Required<LockCreate> & { id: number }

export type HolidayRead = { date: string; name: string; version: number }
export type DayScheduleRead = { date: string; period_set_id: number; version: number }
export type PeriodSetRead = {
  id: number
  term_id: number
  version: number
  name: string
  periods: { number: number; start_time: string; end_time: string }[]
}
