import { blockOf, type BoardCell, type BoardRead, type ChangeRead } from '@timecode/api'
import { hasLesson, slotKey } from './board'
import { BLOCK_PERIODS, PERIODS } from './week'

export type SheetTarget = { kind: 'group' | 'teacher'; id: number }
/** 인쇄 시간표 한 칸. lost = 원래 맡던 수업이 다른 시간·교사로 넘어가 빈 칸 */
export type SheetCell = { cell: BoardCell; lost: boolean }

/** 학급·교사 한 명의 주간 시간표 (slotKey → 칸들) */
export function sheetCells(board: BoardRead, target: SheetTarget): Map<string, SheetCell[]> {
  const result = new Map<string, SheetCell[]>()
  for (const day of board.days)
    for (const cell of day.cells) {
      const has = (ids: number[] | undefined) => !!ids?.includes(target.id)
      const mine =
        target.kind === 'group'
          ? cell.group_id === target.id
          : has(cell.teacher_ids) || has(cell.base?.teacher_ids)
      if (!mine) continue
      const lost = target.kind === 'teacher' && !(hasLesson(cell) && has(cell.teacher_ids))
      const key = slotKey(day.date, cell.period_number)
      result.set(key, [...(result.get(key) ?? []), { cell, lost }])
    }
  // 그 시간에 다른 수업을 맡았으면 넘어간 수업은 적지 않는다
  for (const [key, list] of result) {
    const now = list.filter((x) => !x.lost)
    if (now.length) result.set(key, now)
  }
  return result
}

/** 인쇄할 줄. 방과후 수업이 있으면 방과후1·2가 붙는다 */
export const sheetPeriods = (cells: Map<string, SheetCell[]>) =>
  [...cells.values()].some((list) => list.some((x) => blockOf(x.cell.period_number)))
    ? [...PERIODS, ...BLOCK_PERIODS]
    : PERIODS

const parseIds = (value: string | null) => [
  ...new Set(
    (value ?? '')
      .split(',')
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0),
  ),
]

/** 인쇄 화면 주소의 ?groups=1,2&teachers=3 */
export function parseTargets(params: URLSearchParams): SheetTarget[] {
  return [
    ...parseIds(params.get('groups')).map((id) => ({ kind: 'group' as const, id })),
    ...parseIds(params.get('teachers')).map((id) => ({ kind: 'teacher' as const, id })),
  ]
}

export function printUrl(week: string, targets: SheetTarget[]) {
  const ids = (kind: SheetTarget['kind']) => targets.filter((t) => t.kind === kind).map((t) => t.id)
  const query = [`week=${week}`]
  if (ids('group').length) query.push(`groups=${ids('group').join(',')}`)
  if (ids('teacher').length) query.push(`teachers=${ids('teacher').join(',')}`)
  return `/timetable/print?${query.join('&')}`
}

/** 저장한 교체와 관련된 학급·교사 */
export function changedTargets(changes: ChangeRead[]): SheetTarget[] {
  const unique = (ids: (number | null)[]) => [...new Set(ids.filter((id) => id !== null))]
  return [
    ...unique(changes.map((c) => c.group_id)).map((id) => ({ kind: 'group' as const, id })),
    ...unique(changes.flatMap((c) => [c.new_teacher_id, ...c.co_teacher_ids])).map((id) => ({
      kind: 'teacher' as const,
      id,
    })),
  ]
}
