import type { BoardCell, BoardRead, ChangeCreate } from '@timecode/api'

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

export type RangeScope = 'group' | 'grade' | 'all' | 'teacher'
/** 휴강·행사처럼 여러 칸에 한꺼번에 거는 변경의 입력값 */
export type RangeForm = {
  type: 'cancel' | 'event'
  date: string
  scope: RangeScope
  groupId: number | null
  grade: number | null
  teacherId: number | null
  periods: number[]
  allDay: boolean
}

/** 입력값 → 등록할 변경 목록. 아직 덜 채웠으면 빈 배열. 종일이면 교시 없이 1건 */
export function rangeChanges(form: RangeForm, groups: BoardRead['groups']): ChangeCreate[] {
  const { type, date } = form
  const targets: Pick<ChangeCreate, 'scope' | 'group_id' | 'teacher_id'>[] = {
    all: [{ scope: 'all' as const }],
    teacher: form.teacherId ? [{ scope: 'teacher' as const, teacher_id: form.teacherId }] : [],
    group: form.groupId ? [{ scope: 'group' as const, group_id: form.groupId }] : [],
    grade: groups
      .filter((g) => g.type === 'class' && g.grade === form.grade)
      .map((g) => ({ scope: 'group' as const, group_id: g.id })),
  }[form.scope]
  const periods = form.allDay ? [null] : [...form.periods].sort((a, b) => a - b)
  return targets.flatMap((t) =>
    periods.map((period_number) => ({ date, period_number, type, ...t })),
  )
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
  return cells.map((cell) => todays.filter((c) => matches(c, cell)).reduce(apply, cell))
}
