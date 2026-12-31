import type { BoardCell, BoardRead, CellRef, ChangeCreate, ChangeRead } from '@timecode/api'
import { findCell, findDay, refKey, type BoardIndex } from '../../timetable/board'
import { checkSwap, type SwapCheck } from '../../timetable/swap'
import { PERIODS } from '../../timetable/week'
import { hasLesson } from './changeForm'

const no = (reason: string): SwapCheck => ({ ok: false, reason })
const LAST = PERIODS.at(-1)!

/**
 * 같은 수업이 이어지는 칸들 (실습 2~4교시 등). ref 를 포함해 교시 순으로 준다.
 * 고정된 칸은 못 바꾸므로 거기서 끊는다.
 */
export function lessonRun(board: BoardRead, ref: CellRef): CellRef[] {
  const cells = findDay(board, ref.date)?.cells.filter((c) => c.group_id === ref.group_id) ?? []
  const at = (period: number) => cells.find((c) => c.period_number === period && period <= LAST)
  const me = at(ref.period_number)
  if (!hasLesson(me) || me.locked) return [ref]
  const same = (c: BoardCell | undefined) =>
    hasLesson(c) &&
    !c.locked &&
    c.subject_id === me.subject_id &&
    String(c.teacher_ids) === String(me.teacher_ids)
  let [from, to] = [ref.period_number, ref.period_number]
  while (same(at(from - 1))) from--
  while (same(at(to + 1))) to++
  return Array.from({ length: to - from + 1 }, (_, i) => ({ ...ref, period_number: from + i }))
}

/** sources 를 start 칸부터 차례로 놓을 자리 */
export const targetsOf = (sources: CellRef[], start: CellRef): CellRef[] =>
  sources.map((_, i) => ({ ...start, period_number: start.period_number + i }))

/** 이어진 수업을 start 부터 놓을 교시가 있는지. 되면 null, 안 되면 이유 */
export function runFits(sources: CellRef[], start: CellRef): string | null {
  const targets = targetsOf(sources, start)
  if (targets.at(-1)!.period_number > LAST)
    return `${sources.length}시간을 이어서 넣을 교시가 모자라요`
  const mine = new Set(sources.map(refKey))
  return targets.some((t) => mine.has(refKey(t))) ? '지금 있는 시간과 겹쳐요' : null
}

/**
 * 이어진 수업을 통째로 start 부터 놓을 수 있는지.
 * answers 는 sources 마다 서버가 알려 준 칸별 결과. 없는 칸은 화면의 시간표로 확인한다.
 */
export function checkRun(
  board: BoardRead,
  ix: BoardIndex,
  sources: CellRef[],
  start: CellRef,
  answers: (Map<string, SwapCheck> | undefined)[] = [],
): SwapCheck {
  const unfit = runFits(sources, start)
  if (unfit) return no(unfit)
  const targets = targetsOf(sources, start)
  const checks = sources.map(
    (s, i) => answers[i]?.get(refKey(targets[i]!)) ?? checkSwap(board, ix, s, targets[i]!),
  )
  return checks.find((c) => !c.ok) ?? checks.find((c) => c.ok && c.kind === 'swap') ?? checks[0]!
}

/** start 부터 n칸과 바꾸면 중간이 잘리는, 이어진 수업의 전체 시간 수. 안 잘리면 0 */
export function brokenRun(board: BoardRead, start: CellRef, n: number): number {
  const taken = new Set(
    Array.from({ length: n }, (_, i) =>
      refKey({ ...start, period_number: start.period_number + i }),
    ),
  )
  for (let i = 0; i < n; i++) {
    const run = lessonRun(board, { ...start, period_number: start.period_number + i })
    if (run.some((r) => !taken.has(refKey(r)))) return run.length
  }
  return 0
}

/** 칸마다 지금 있는 수업 (refKey → 수업). 고른 뒤에 달라졌는지 보려고 고를 때 적어 둔다 */
export const lessonsAt = (board: BoardRead, cells: CellRef[]): Map<string, string> =>
  new Map(cells.map((at) => [refKey(at), lessonKey(findCell(board, at))]))

/** 고정이나 메모는 어느 수업인지와 상관없어 보지 않는다 */
function lessonKey(cell: BoardCell | undefined): string {
  if (cell?.status === 'event') return 'event'
  return hasLesson(cell) ? JSON.stringify([cell.subject_id, cell.teacher_ids, cell.room_id]) : ''
}

/** 적어 둔 뒤로 수업이 달라진 칸 */
export function changedSince(board: BoardRead, seen: Map<string, string>): Set<string> {
  const now = new Map(
    board.days.flatMap((d) =>
      d.cells.map((c) => [refKey({ ...c, date: d.date }), lessonKey(c)] as const),
    ),
  )
  return new Set([...seen].filter(([key, was]) => (now.get(key) ?? '') !== was).map(([key]) => key))
}

/** 결보강: 교시마다 1건. 팀티칭이면 빠지는 교사만 바뀐다 */
export function substituteChanges(
  sources: CellRef[],
  absent: number | undefined,
  newTeacher: number,
): ChangeCreate[] {
  return sources.map((s) => ({
    ...s,
    scope: 'group',
    type: 'substitute',
    teacher_id: absent,
    new_teacher_id: newTeacher,
  }))
}

/** 휴강: 교시마다 1건 */
export const cancelChanges = (sources: CellRef[]): ChangeCreate[] =>
  sources.map((s) => ({ ...s, scope: 'group', type: 'cancel' }))

/** 같은 시간에 같은 교사가 같은 과목을 가르치는 다른 반(합반)까지. 교실은 함께 바뀌어야 한다 */
export function withMates(board: BoardRead, sources: CellRef[]): CellRef[] {
  return sources.flatMap((s) => {
    const me = findCell(board, s)
    if (!hasLesson(me) || !me.teacher_ids.length) return [s]
    const mates = (findDay(board, s.date)?.cells ?? []).filter(
      (c) =>
        hasLesson(c) &&
        c.group_id !== s.group_id &&
        c.period_number === s.period_number &&
        c.subject_id === me.subject_id &&
        String(c.teacher_ids) === String(me.teacher_ids),
    )
    return [s, ...mates.map((c) => ({ ...s, group_id: c.group_id }))]
  })
}

/** cells 와 같은 시간에 있는 다른 수업. 그 교사·교실은 쓸 수 없다 */
export function busyAt(board: BoardRead, cells: CellRef[]): BoardCell[] {
  const mine = new Set(cells.map(refKey))
  const times = new Map(cells.map((c) => [`${c.date}|${c.period_number}`, c]))
  return [...times.values()].flatMap(
    (t) =>
      findDay(board, t.date)?.cells.filter(
        (c) =>
          hasLesson(c) &&
          c.period_number === t.period_number &&
          !mine.has(refKey({ ...c, date: t.date })),
      ) ?? [],
  )
}

/** cells 와 같은 요일·교시에 매주 다른 반이 쓰는 교실 → 그 반. 이 날만 바뀐 것은 보지 않는다 */
export function weeklyRooms(board: BoardRead, cells: CellRef[]): Map<number, number> {
  const mine = new Set(cells.map(refKey))
  return new Map(
    cells.flatMap((t) =>
      (findDay(board, t.date)?.cells ?? []).flatMap((c) =>
        c.period_number === t.period_number &&
        c.base?.room_id &&
        !mine.has(refKey({ ...c, date: t.date }))
          ? [[c.base.room_id, c.group_id] as const]
          : [],
      ),
    ),
  )
}

/** 교실변경: 칸마다 1건. 이미 그 교실인 칸은 뺀다 */
export const roomChanges = (board: BoardRead, cells: CellRef[], roomId: number): ChangeCreate[] =>
  cells
    .filter((s) => findCell(board, s)?.room_id !== roomId)
    .map(({ date, period_number, group_id }) => ({
      date,
      period_number,
      group_id,
      scope: 'group',
      type: 'room',
      room_id: roomId,
    }))

export type LessonEdit = {
  subjectId: number | null
  teacherId: number | null
  roomId: number | null
}

/** 수업변경·수업추가. cell 이 없으면 빈 시간에 새로 넣는 것. 바뀐 게 없으면 빈 배열 */
export function editChanges(
  sources: CellRef[],
  cell: BoardCell | undefined,
  { subjectId, teacherId, roomId }: LessonEdit,
): ChangeCreate[] {
  const old = hasLesson(cell) ? cell : undefined
  const room = roomId && roomId !== old?.room_id ? { room_id: roomId } : {}
  const make = (rest: Omit<ChangeCreate, 'date' | 'scope'>) =>
    sources.map((s): ChangeCreate => ({ ...s, scope: 'group', ...rest }))
  const lead = old?.teacher_ids[0]
  // 교사가 없는 수업도 교실만은 바꿀 수 있다
  if (old && subjectId === old.subject_id && teacherId === (lead ?? null))
    return room.room_id ? make({ type: 'room', ...room }) : []
  if (!subjectId || !teacherId) return []
  return make({
    type: 'substitute',
    teacher_id: lead,
    new_teacher_id: teacherId,
    ...(subjectId !== old?.subject_id && { subject_id: subjectId }),
    ...room,
  })
}

export type Mark = '교체' | '결보강' | '변경' | '교실' | '휴강' | '행사' | null

/** 바뀐 칸에 무엇이 걸렸는지. 가장 나중에 적용된 변경을 따른다 */
export function markOf(cell: BoardCell, changes: Map<number, ChangeRead>): Mark {
  if (cell.status === 'normal') return null
  if (cell.status === 'event') return '행사'
  const last = changes.get(cell.change_ids.at(-1)!)
  if (cell.status === 'cancelled') return last?.swap_pair_id ? '교체' : '휴강'
  if (last?.type === 'swap') return '교체'
  if (last?.type === 'room') return '교실'
  if (last?.type === 'substitute') return last.subject_id ? '변경' : '결보강'
  return '변경'
}

/** 보고 있는 반들의 수업이 바뀐 날. 하루씩 보는 표에서 다른 날의 변경을 알려 준다 */
export function changedDates(board: BoardRead, groups: { id: number }[]): string[] {
  const ids = new Set(groups.map((g) => g.id))
  return board.days
    .filter((d) => d.cells.some((c) => ids.has(c.group_id) && c.status !== 'normal'))
    .map((d) => d.date)
}

/** 이 칸만 되돌릴 수 있는 변경. 전교·교사 단위 변경은 다른 칸까지 바뀌어 이력에서 되돌린다 */
export function revertible(cell: BoardCell, changes: Map<number, ChangeRead>): ChangeRead | null {
  const last = changes.get(cell.change_ids.at(-1)!)
  return last?.scope === 'group' && last.period_number ? last : null
}
