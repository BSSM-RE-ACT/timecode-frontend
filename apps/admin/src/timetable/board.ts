import type { BoardRead, BoardCell, BoardDay, CellRef, LessonRead } from '@timecode/api'

/** 휴강·행사가 아니라 실제로 수업이 있는 칸인지 */
export function hasLesson(cell: BoardCell | undefined): cell is BoardCell {
  return cell?.status === 'normal' || cell?.status === 'changed'
}

export const slotKey = (date: string, period: number) => `${date}|${period}`
export const refKey = (r: CellRef) => `${slotKey(r.date, r.period_number)}|${r.group_id}`
export const sameRef = (a: CellRef | null, b: CellRef | null) =>
  !!a && !!b && refKey(a) === refKey(b)

export type PlacedCell = BoardCell & { date: string }
export const refOf = (c: PlacedCell): CellRef => ({
  date: c.date,
  period_number: c.period_number,
  group_id: c.group_id,
})

export function findDay(board: BoardRead, date: string): BoardDay | undefined {
  return board.days.find((d) => d.date === date)
}
export function findCell(board: BoardRead, ref: CellRef): BoardCell | undefined {
  return findDay(board, ref.date)?.cells.find(
    (c) => c.period_number === ref.period_number && c.group_id === ref.group_id,
  )
}

export type BoardIndex = ReturnType<typeof indexBoard>

/** 이름 찾기 + 교사·학급·교실별 칸 묶음 */
export function indexBoard(board: BoardRead) {
  const names = (items: { id: number; name: string }[]) => new Map(items.map((x) => [x.id, x.name]))
  const teachers = names(board.teachers)
  const rooms = names(board.rooms)
  const subjects = names(board.subjects)
  const groups = new Map(board.groups.map((g) => [g.id, g]))

  type Rows = Map<number, Map<string, PlacedCell[]>>
  const byTeacher: Rows = new Map()
  const byGroup: Rows = new Map()
  const byRoom: Rows = new Map()
  const put = (rows: Rows, id: number, cell: PlacedCell) => {
    let row = rows.get(id)
    if (!row) rows.set(id, (row = new Map()))
    const key = slotKey(cell.date, cell.period_number)
    const list = row.get(key)
    if (list) list.push(cell)
    else row.set(key, [cell])
  }
  for (const day of board.days)
    for (const c of day.cells) {
      const cell = { ...c, date: day.date }
      put(byGroup, c.group_id, cell)
      // 휴강 칸은 학급 줄에만 남기고, 교사·교실은 비어 있는 것으로 본다
      if (!hasLesson(c)) continue
      for (const id of c.teacher_ids) put(byTeacher, id, cell)
      if (c.room_id !== null) put(byRoom, c.room_id, cell)
    }

  const lessonText = (l: LessonRead | null) => {
    if (!l) return '수업 없음'
    const who = l.teacher_ids.map((id) => teachers.get(id) ?? '?').join(', ')
    const subject = l.subject_id === null ? '수업' : (subjects.get(l.subject_id) ?? '?')
    return who ? `${subject} (${who})` : subject
  }

  return {
    teacherName: (id: number) => teachers.get(id) ?? '?',
    roomName: (id: number | null) => (id === null ? '' : (rooms.get(id) ?? '?')),
    subjectName: (id: number | null) => (id === null ? '' : (subjects.get(id) ?? '?')),
    groupCode: (id: number) => groups.get(id)?.code ?? '?',
    lessonText,
    byTeacher,
    byGroup,
    byRoom,
  }
}

/** 칸에 마우스를 올렸을 때: 바뀐 칸이면 원래 수업까지 */
export function cellTip(ix: BoardIndex, cell: PlacedCell, slot: string): string {
  // 방과후 강좌는 그룹 이름이 곧 과목 이름이라 한 번만 적는다
  const group = ix.groupCode(cell.group_id)
  const where = [group !== ix.subjectName(cell.subject_id) && group, ix.roomName(cell.room_id)]
    .filter(Boolean)
    .join(' · ')
  const lock = cell.locked ? ' · 고정' : ''
  if (cell.status === 'cancelled')
    return `${slot} · 휴강${lock}\n원래 ${ix.lessonText(cell.base)}\n${where}`
  if (cell.status === 'event')
    return `${slot} · 행사${lock}\n${cell.memo ?? `원래 ${ix.lessonText(cell.base)}`}\n${where}`
  if (cell.status === 'changed') {
    const from = ix.roomName(cell.base?.room_id ?? null)
    const moved = cell.base && cell.base.room_id !== cell.room_id && from ? `\n원래 ${from}` : ''
    return `${slot} · 변경${lock}\n원래 ${ix.lessonText(cell.base)} → ${ix.lessonText(cell)}\n${where}${moved}`
  }
  return `${slot}${lock}\n${ix.lessonText(cell)}\n${where}`
}
