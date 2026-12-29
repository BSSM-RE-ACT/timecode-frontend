import { blockOf, type BoardCell, type BoardRead, type ChangeRead } from '@timecode/api'
import { hasLesson, slotKey } from './board'
import { BLOCK_PERIODS, PERIODS } from './week'

type GroupRef = Pick<BoardRead['groups'][number], 'id' | 'grade'>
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

/** 여러 개를 한 번에 추가한다. 이미 고른 것도 새로 추가한 순서에 맞춰 옮긴다 */
export const addTargets = (targets: SheetTarget[], added: SheetTarget[]): SheetTarget[] => [
  ...targets.filter((t) => !added.some((a) => a.kind === t.kind && a.id === t.id)),
  ...added,
]

/** 학급 추가 목록에서 고른 값: all = 전체, grade:1 = 1학년 전체, 그 밖은 학급 id */
export function pickClasses(classes: GroupRef[], value: string): SheetTarget[] {
  const grade = value.startsWith('grade:') ? Number(value.slice(6)) : null
  return classes
    .filter((g) => value === 'all' || (grade !== null ? g.grade === grade : g.id === Number(value)))
    .map((g) => ({ kind: 'group', id: g.id }))
}

/** 인쇄 칸에 크게 적으려고 과목·교사 이름을 앞 두 글자로 줄인다 */
export const shortName = (name: string) => [...name.replace(/\s/g, '')].slice(0, 2).join('')

/** PDF로 저장할 때 파일 이름이 되는 문서 제목 */
export const sheetTitle = (names: string[], week: string) =>
  `${names[0]}${names.length > 1 ? ` 외 ${names.length - 1}개` : ''} 시간표 ${week}`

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
