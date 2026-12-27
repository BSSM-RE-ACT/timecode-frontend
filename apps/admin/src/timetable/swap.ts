import { findCell, findDay, hasLesson, refKey, sameRef, type BoardIndex } from './board'
import {
  blockOf,
  EMPTY_CELL,
  type BoardRead,
  type BoardCell,
  type CellRef,
  type ChangeCreate,
  type LessonRead,
  type SwapCandidates,
  type SwapStep,
} from '@timecode/api'
import { PERIODS, slotLabel } from './week'

/**
 * 교체 가능 여부를 board 데이터만으로 계산한다. 끌기 시작할 때 바로 보여 주려는 것이고,
 * 서버의 답(/changes/swap-candidates)이 오면 mergeChecks로 바꾼다. 교사 출장·빈 칸 고정은 서버만 안다.
 * 같은 학급 안에서만 바꾼다. 다른 반 수업과 바꾸면 두 반의 과목 시수가 달라지기 때문이다.
 */
export type SwapCheck = { ok: true; kind: 'swap' | 'move' } | { ok: false; reason: string }

const no = (reason: string): SwapCheck => ({ ok: false, reason })

/** 이 칸의 수업을 끌어 옮길 수 있는지. 되면 null, 안 되면 이유 */
export function whyNotMovable(cell: BoardCell | undefined): string | null {
  if (cell?.status === 'event') return '행사가 있는 칸이에요'
  if (!hasLesson(cell)) return '옮길 수업이 없어요'
  if (blockOf(cell.period_number)) return '방과후 강좌는 시간표 변경의 방과후 탭에서 바꿔 주세요'
  if (cell.locked) return '고정된 칸이에요'
  if (cell.subject_id === null || cell.teacher_ids.length === 0)
    return '과목과 교사가 정해진 수업만 바꿀 수 있어요'
  return null
}

const sameTeachers = (a: LessonRead, b: LessonRead) =>
  a.teacher_ids.length === b.teacher_ids.length &&
  a.teacher_ids.every((id, i) => id === b.teacher_ids[i])

const sameLesson = (a: LessonRead, b: LessonRead) =>
  a.subject_id === b.subject_id &&
  a.room_id !== null &&
  a.room_id === b.room_id &&
  sameTeachers(a, b)

/** lesson을 at 칸에 넣었을 때 교사·교실이 겹치는 다른 반 수업들 */
export function clashWith(
  board: BoardRead,
  ix: BoardIndex,
  lesson: LessonRead,
  at: CellRef,
): { other: BoardCell; reason: string }[] {
  const found = []
  for (const other of findDay(board, at.date)?.cells ?? []) {
    if (other.period_number !== at.period_number || other.group_id === at.group_id) continue
    if (!hasLesson(other) || sameLesson(lesson, other)) continue
    const slot = slotLabel(at.date, at.period_number)
    const code = ix.groupCode(other.group_id)
    const teacher = lesson.teacher_ids.find((id) => other.teacher_ids.includes(id))
    if (teacher !== undefined)
      found.push({
        other,
        reason: `${ix.teacherName(teacher)} 선생님이 ${slot}에 ${code} 수업이 있어요`,
      })
    else if (lesson.room_id !== null && lesson.room_id === other.room_id)
      found.push({
        other,
        reason: `${ix.roomName(lesson.room_id)}에 ${slot} ${code} 수업이 있어요`,
      })
  }
  return found
}

/** 다른 반과 겹치는지는 빼고, 두 칸 자체를 맞바꿀 수 있는지. 되면 null, 안 되면 이유 */
export function whyNotSwap(board: BoardRead, source: CellRef, target: CellRef): string | null {
  if (sameRef(source, target)) return '같은 칸이에요'
  if (source.group_id !== target.group_id) return '같은 학급 안에서만 바꿀 수 있어요'
  if (blockOf(target.period_number)) return '정규 수업은 방과후 시간으로 옮길 수 없어요'
  const a = findCell(board, source)
  const blocked = whyNotMovable(a)
  if (!a || blocked) return blocked ?? '옮길 수업이 없어요'

  // 함께 바꾸는 반은 빈 칸 쪽이 source 가 되기도 해서 두 날을 다 본다
  if ([source, target].some((r) => findDay(board, r.date)?.day_off !== false))
    return '수업이 없는 날이에요'
  const b = findCell(board, target)
  if (b?.locked) return '고정된 칸이에요'
  if (b?.status === 'event') return '행사가 있는 칸이에요'
  if (hasLesson(b)) {
    const reason = whyNotMovable(b)
    if (reason) return reason
    if (a.subject_id === b.subject_id && sameTeachers(a, b))
      return '같은 수업이라 바꿔도 그대로예요'
  }
  return null
}

export function checkSwap(
  board: BoardRead,
  ix: BoardIndex,
  source: CellRef,
  target: CellRef,
): SwapCheck {
  const blocked = whyNotSwap(board, source, target)
  if (blocked) return no(blocked)
  const a = findCell(board, source)!
  const b = findCell(board, target)
  const problem =
    clashWith(board, ix, a, target)[0] ?? (hasLesson(b) && clashWith(board, ix, b, source)[0])
  if (problem) return no(problem.reason)
  return { ok: true, kind: hasLesson(b) ? 'swap' : 'move' }
}

export type Candidate = { target: CellRef; kind: 'swap' | 'move'; sameDay: boolean }

/** 한 주의 모든 칸 검사 결과 (refKey → 결과). 선택한 칸 자신은 뺀다. */
export function checkWeek(
  board: BoardRead,
  ix: BoardIndex,
  source: CellRef,
): Map<string, SwapCheck> {
  const result = new Map<string, SwapCheck>()
  for (const day of board.days)
    for (const period_number of PERIODS) {
      const target = { date: day.date, period_number, group_id: source.group_id }
      if (!sameRef(source, target)) result.set(refKey(target), checkSwap(board, ix, source, target))
    }
  return result
}

/** 화면에서 계산한 결과를 서버의 답으로 바꾼다 */
export function mergeChecks(
  local: Map<string, SwapCheck>,
  server: SwapCandidates | undefined,
): Map<string, SwapCheck> {
  if (!server) return local
  const answers = new Map(server.targets.map((t) => [refKey(t), t]))
  return new Map(
    [...local].map(([key, check]) => {
      const t = answers.get(key)
      if (!t) return [key, check.ok ? no('그날 교시표에 없는 교시예요') : check]
      return [key, t.ok ? { ok: true, kind: t.kind } : no(t.reason ?? '바꿀 수 없는 칸이에요')]
    }),
  )
}

/** 저장할 때 보낼 값. 화면을 연 뒤 칸이 바뀌었으면 서버가 거절한다. */
export function toStep(board: BoardRead, source: CellRef, target: CellRef): SwapStep {
  const versioned = ({ date, period_number, group_id }: CellRef) => ({
    date,
    period_number,
    group_id,
    version: findCell(board, { date, period_number, group_id })?.version ?? EMPTY_CELL,
  })
  return { source: versioned(source), target: versioned(target) }
}

/** 바꿀 수 있는 칸 목록. 같은 날 먼저, 맞교체가 빈 칸 이동보다 먼저, 그다음 날짜·교시 순 */
export function findCandidates(
  board: BoardRead,
  source: CellRef,
  checks: Map<string, SwapCheck>,
): Candidate[] {
  const list: Candidate[] = []
  for (const day of board.days)
    for (const period_number of PERIODS) {
      const target = { date: day.date, period_number, group_id: source.group_id }
      const check = checks.get(refKey(target))
      if (check?.ok) list.push({ target, kind: check.kind, sameDay: day.date === source.date })
    }
  const rank = (c: Candidate) => (c.sameDay ? 0 : 2) + (c.kind === 'swap' ? 0 : 1)
  return list.sort((x, y) => rank(x) - rank(y)) // 안정 정렬이라 날짜·교시 순은 유지된다
}

/** 교체를 적용한 board. 저장 전 미리보기용이고 원본은 바꾸지 않는다. */
export function applySwap(board: BoardRead, source: CellRef, target: CellRef): BoardRead {
  const a = findCell(board, source)
  const b = findCell(board, target)
  if (!hasLesson(a)) return board

  const place = (ref: CellRef, old: BoardCell | undefined, lesson: BoardCell | null): BoardCell => {
    const cell: BoardCell = old ?? {
      period_number: ref.period_number,
      group_id: ref.group_id,
      subject_id: null,
      teacher_ids: [],
      room_id: null,
      status: 'normal',
      base: null,
      locked: false,
      change_ids: [],
      memo: null,
      version: EMPTY_CELL,
    }
    if (!lesson) return { ...cell, status: 'cancelled' }
    const { subject_id, teacher_ids, room_id } = lesson
    return { ...cell, subject_id, teacher_ids, room_id, status: 'changed' }
  }
  const replaced = new Map([
    [refKey(source), place(source, a, hasLesson(b) ? b : null)],
    [refKey(target), place(target, b, a)],
  ])
  return {
    ...board,
    days: board.days.map((day) => {
      const mine = [source, target].filter((r) => r.date === day.date)
      if (mine.length === 0) return day
      const keys = new Set(mine.map(refKey))
      const keep = day.cells.filter((c) => !keys.has(refKey({ ...c, date: day.date })))
      const cells = [...keep, ...mine.map((r) => replaced.get(refKey(r))!)]
      cells.sort((x, y) => x.period_number - y.period_number || x.group_id - y.group_id)
      return { ...day, cells }
    }),
  }
}

/** /changes/validate 로 보낼 변경 2건. 저장 API(/changes/swap)가 만드는 것과 같다. */
export function toChanges(
  board: BoardRead,
  source: CellRef,
  target: CellRef,
  pairId: string,
): ChangeCreate[] {
  const a = findCell(board, source)
  const b = findCell(board, target)
  const make = (to: CellRef, lesson: BoardCell | undefined): ChangeCreate => ({
    ...to,
    scope: 'group',
    swap_pair_id: pairId,
    ...(hasLesson(lesson)
      ? {
          type: 'swap',
          subject_id: lesson.subject_id,
          new_teacher_id: lesson.teacher_ids[0],
          co_teacher_ids: lesson.teacher_ids.slice(1),
          room_id: lesson.room_id,
        }
      : { type: 'cancel' }),
  })
  return [make(source, b), make(target, a)]
}
