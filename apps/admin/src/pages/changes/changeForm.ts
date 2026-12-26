import type { BoardCell, BoardRead, ChangeCreate, ChangeScope } from '@timecode/api'

export type ChangeKind = 'swap' | 'substitute' | 'cancel' | 'room' | 'event'

export type ChangeForm = {
  kind: ChangeKind
  date: string
  /** 휴강·행사의 대상. 나머지는 항상 학급 단위 */
  scope: ChangeScope
  groupId: number | null
  teacherId: number | null
  /** 휴강·행사는 여러 교시, 나머지는 첫 번째 것만 쓴다. 비면 종일 */
  periods: number[]
  allDay: boolean
  /** 교체의 B 칸 */
  dateB: string
  periodB: number | null
  /** 보강: 새로 들어갈 교사, 팀티칭이면 빠지는 교사, 과목을 바꿀 때의 과목 */
  newTeacherId: number | null
  replacedTeacherId: number | null
  subjectId: number | null
  roomId: number | null
  memo: string
}

/** 휴강·행사가 아니라 실제로 수업이 있는 칸인지 */
export const hasLesson = (
  c: BoardCell | undefined,
): c is BoardCell & { status: 'normal' | 'changed' } =>
  !!c && (c.status === 'normal' || c.status === 'changed')

export function dayCells(boards: (BoardRead | undefined)[], date: string): BoardCell[] {
  for (const board of boards) {
    const day = board?.days.find((d) => d.date === date)
    if (day) return day.cells
  }
  return []
}

const at = (cells: BoardCell[], group: number | null, period: number | null | undefined) =>
  cells.find((c) => c.group_id === group && c.period_number === period)

/** 검증용 교체 묶음 번호. 저장은 /changes/swap 이 새 번호를 만든다 */
const PREVIEW_PAIR = '00000000-0000-4000-8000-000000000000'

/**
 * 입력값 → 등록할 변경 목록. 아직 덜 채웠으면 빈 배열.
 * 교체는 미리보기·검증에만 쓰고 저장은 /changes/swap 으로 한다.
 */
export function buildChanges(
  form: ChangeForm,
  cellsA: BoardCell[],
  cellsB: BoardCell[],
): ChangeCreate[] {
  const { kind, date, groupId } = form
  const period = form.periods[0]
  const cell = at(cellsA, groupId, period)

  if (kind === 'cancel' || kind === 'event') {
    const target = {
      all: {},
      group: groupId ? { group_id: groupId } : null,
      teacher: form.teacherId ? { teacher_id: form.teacherId } : null,
    }[form.scope]
    if (!target || (!form.allDay && !form.periods.length)) return []
    const periods = form.allDay ? [null] : [...form.periods].sort((a, b) => a - b)
    return periods.map((period_number) => ({
      date,
      period_number,
      scope: form.scope,
      type: kind,
      ...target,
    }))
  }

  if (!groupId || !period || !hasLesson(cell)) return []
  const base = { scope: 'group', group_id: groupId } as const

  if (kind === 'room')
    return form.roomId
      ? [{ ...base, date, period_number: period, type: 'room', room_id: form.roomId }]
      : []

  if (kind === 'substitute') {
    const team = cell.teacher_ids.length > 1
    if (!form.newTeacherId || (team && !form.replacedTeacherId)) return []
    return [
      {
        ...base,
        date,
        period_number: period,
        type: 'substitute',
        new_teacher_id: form.newTeacherId,
        ...(team && { teacher_id: form.replacedTeacherId }),
        ...(form.subjectId && { subject_id: form.subjectId }),
      },
    ]
  }

  if (!form.periodB || (form.dateB === date && form.periodB === period)) return []
  const other = at(cellsB, groupId, form.periodB)
  const place = (date: string, period_number: number, from: BoardCell): ChangeCreate => ({
    ...base,
    date,
    period_number,
    type: 'swap',
    subject_id: from.subject_id,
    new_teacher_id: from.teacher_ids[0],
    room_id: from.room_id,
    swap_pair_id: PREVIEW_PAIR,
  })
  return [
    hasLesson(other)
      ? place(date, period, other)
      : { ...base, date, period_number: period, type: 'cancel', swap_pair_id: PREVIEW_PAIR },
    place(form.dateB, form.periodB, cell),
  ]
}

function matches(change: ChangeCreate, cell: BoardCell) {
  if (change.period_number && change.period_number !== cell.period_number) return false
  if (change.scope === 'all') return true
  if (change.scope === 'group') return change.group_id === cell.group_id
  return !!cell.base?.teacher_ids.includes(change.teacher_id!)
}

function apply(cell: BoardCell, change: ChangeCreate): BoardCell {
  if (change.type === 'cancel') return { ...cell, status: 'cancelled' }
  if (change.type === 'event') return { ...cell, status: 'event' }
  const next: BoardCell = { ...cell, status: 'changed', room_id: change.room_id ?? cell.room_id }
  if (change.type === 'room') return next
  next.subject_id = change.subject_id ?? cell.subject_id
  if (change.new_teacher_id)
    next.teacher_ids =
      change.teacher_id && cell.teacher_ids.includes(change.teacher_id)
        ? cell.teacher_ids.map((t) => (t === change.teacher_id ? change.new_teacher_id! : t))
        : [change.new_teacher_id]
  return next
}

/** 그날 칸에 변경을 얹은 모습. 등록하는 변경이 가장 나중 것이라 그대로 덮어쓴다. */
export function previewDay(cells: BoardCell[], changes: ChangeCreate[], date: string): BoardCell[] {
  const todays = changes.filter((c) => c.date === date)
  const added = todays
    .filter((c) => c.type === 'swap' && !at(cells, c.group_id ?? null, c.period_number))
    .map((c): BoardCell => ({
      period_number: c.period_number!,
      group_id: c.group_id!,
      subject_id: null,
      teacher_ids: [],
      room_id: null,
      status: 'normal',
      base: null,
      locked: false,
      change_ids: [],
      memo: null,
      version: '',
    }))
  return [...cells, ...added].map((cell) =>
    todays.filter((c) => matches(c, cell)).reduce(apply, cell),
  )
}
