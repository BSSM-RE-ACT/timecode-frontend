import {
  cardsOf,
  PERIODS,
  resourcesOf,
  slotName,
  slotOf,
  SLOTS,
  spanOf,
  type CellEntry,
  type HomeRooms,
  type Plan,
  type PlanLesson,
} from './model'

/**
 * 표에 바로 입력하기: 칸의 글자 ↔ 수업, 엑셀에서 복사한 표 읽기.
 * 넣을 수 없는 칸(모르는 이름, 겹침)은 지우지 않고 plan.typed 에 남겨 고칠 수 있게 한다.
 */
type Named = { id: number; name: string }
export type Names = {
  groups: { id: number; code: string }[]
  teachers: (Named & { subjects: string[] | null })[]
  rooms: Named[]
  subjects: Named[]
  homeRooms: HomeRooms
}
type Unit = CellEntry & { groupIds: number[] }

export const cellKey = (groupId: number, slot: number) => `${groupId}:${slot}`

// ---------- 글자 ↔ 수업 ----------
const SEPARATOR = /[\s,/·()[\]]+/
const tokensOf = (text: string) => text.toLowerCase().split(SEPARATOR).filter(Boolean)
/** 띄어쓰기·괄호가 달라도 같은 이름으로 본다 */
const compact = (text: string) => tokensOf(text).join('')
const find = <T extends Named>(list: T[], text: string) =>
  list.filter((x) => compact(x.name) === text)

/** '수학 김민준 음악실'. 교실은 홈교실이 아닐 때만 */
export function entryText(entry: CellEntry, names: Names): string {
  const name = (list: Named[], id: number) => list.find((x) => x.id === id)?.name ?? '?'
  return [
    name(names.subjects, entry.subjectId),
    entry.teacherIds.map((id) => name(names.teachers, id)).join(', '),
    entry.roomId === null ? '' : name(names.rooms, entry.roomId),
  ]
    .filter(Boolean)
    .join(' ')
}

type Parsed = { entry: CellEntry; error?: undefined } | { error: string }

/** lessons 는 교사를 안 적었을 때 채우고, 같은 이름을 가려내는 데 쓴다 */
export function parseEntry(text: string, groupId: number, names: Names, lessons: Unit[]): Parsed {
  const tokens = tokensOf(text)
  let used = tokens.length
  let subject: Named | undefined
  for (; used > 0; used--) {
    subject = find(names.subjects, tokens.slice(0, used).join(''))[0]
    if (subject) break
  }
  if (!subject) return { error: `기준 데이터에 ‘${tokens[0] ?? text.trim()}’ 과목이 없어요.` }

  const subjectId = subject.id
  const subjectKey = compact(subject.name)
  const teaches = (t: Names['teachers'][number]) =>
    t.subjects?.some((s) => compact(s) === subjectKey) ||
    lessons.some((l) => l.subjectId === subjectId && l.teacherIds.includes(t.id))
  const teacherIds: number[] = []
  let roomId: number | null = null

  for (let i = used; i < tokens.length;) {
    let next = 0
    for (let end = tokens.length; end > i && !next; end--) {
      const word = tokens.slice(i, end).join('')
      let teachers = find(names.teachers, word)
      const room = find(names.rooms, word)[0]
      // 학급 시간표 엑셀은 교사 이름이 두 글자로 잘려 있기도 하다
      if (!teachers.length && !room && end === i + 1 && word.length >= 2)
        teachers = names.teachers.filter((t) => compact(t.name).startsWith(word))
      if (teachers.length > 1) {
        const sure = teachers.filter(teaches)
        if (sure.length !== 1)
          return { error: `‘${word}’ 선생님이 여럿이라 누구인지 알 수 없어요.` }
        teachers = sure
      }
      if (teachers[0]) {
        if (!teacherIds.includes(teachers[0].id)) teacherIds.push(teachers[0].id)
      } else if (room) {
        if (roomId !== null) return { error: '교실은 하나만 적을 수 있어요.' }
        roomId = room.id
      } else continue
      next = end
    }
    if (!next) return { error: `기준 데이터에 ‘${tokens[i]}’ 선생님이나 교실이 없어요.` }
    i = next
  }

  if (used === tokens.length) {
    // 과목만 적으면 그 학급의 같은 과목을 따라간다
    const same = new Map(
      lessons
        .filter((l) => l.subjectId === subjectId && l.groupIds.includes(groupId))
        .map((l) => [JSON.stringify([l.teacherIds, l.roomId]), l]),
    )
    const [only] = same.values()
    if (only && same.size === 1)
      return { entry: { subjectId, teacherIds: only.teacherIds, roomId: only.roomId } }
  }
  return { entry: { subjectId, teacherIds: teacherIds.sort((a, b) => a - b), roomId } }
}

/** 입력하는 동안 보여 줄 후보. 이 학급에서 쓰는 수업이 먼저 나온다 */
export function suggest(text: string, groupId: number, names: Names, plan: Plan): string[] {
  const word = compact(text)
  if (!word) return []
  const mine = (l: PlanLesson) => (l.groupIds.includes(groupId) ? 0 : 1)
  const known = [...plan.lessons].sort((a, b) => mine(a) - mine(b)).map((l) => entryText(l, names))
  const withTeacher = names.subjects
    .filter((s) => word.startsWith(compact(s.name)))
    .flatMap((s) => {
      const teaches = (t: Names['teachers'][number]) => (t.subjects?.includes(s.name) ? 0 : 1)
      return [...names.teachers]
        .sort((a, b) => teaches(a) - teaches(b))
        .map((t) => `${s.name} ${t.name}`)
    })
  const all = [...new Set([...known, ...names.subjects.map((s) => s.name), ...withTeacher])]
  const hits = all.map((t) => ({ t, at: compact(t).indexOf(word) })).filter((x) => x.at !== -1)
  return hits
    .filter((x) => x.t !== text.trim())
    .sort((a, b) => Number(a.at > 0) - Number(b.at > 0))
    .slice(0, 6)
    .map((x) => x.t)
}

// ---------- 칸 고치기 ----------
export type Edit = { groupId: number; slot: number; text: string }
type Piece = { unit: Unit; slot: number; fixed: boolean }

const unitOf = ({ groupIds, subjectId, teacherIds, roomId }: Unit): Unit => ({
  groupIds,
  subjectId,
  teacherIds,
  roomId,
})
const unitKey = (u: Unit) => JSON.stringify([u.groupIds, u.subjectId, u.teacherIds, u.roomId])

/** 시간마다 놓인 수업. 이어지는 수업도 한 교시씩 나눈다 */
function piecesOf(plan: Plan): Piece[][] {
  const slots: Piece[][] = Array.from({ length: SLOTS }, () => [])
  const fixed = new Set(plan.fixed)
  for (const { id, lesson, size } of cardsOf(plan.lessons)) {
    const start = plan.placed[id]
    if (start === undefined) continue
    for (const slot of spanOf(start, size) ?? [])
      slots[slot]!.push({ unit: unitOf(lesson), slot, fixed: fixed.has(id) })
  }
  return slots
}

const newUnit = (groupId: number, entry: CellEntry, names: Names): Unit => ({
  ...entry,
  groupIds: [groupId],
  roomId: entry.roomId === (names.homeRooms.get(groupId) ?? null) ? null : entry.roomId,
})
const sameTeaching = (a: Unit, b: Unit) =>
  a.subjectId === b.subjectId && a.teacherIds.join() === b.teacherIds.join()

type Problem = { message: string; joins?: undefined } | { message?: undefined; joins?: Piece }

/** 넣을 수 없는 이유. 교실까지 똑같이 적은 다른 반 수업이 있으면 합반(joins)으로 본다 */
function check(plan: Plan, here: Piece[], unit: Unit, slot: number, names: Names): Problem {
  const teacher = (id: number) => names.teachers.find((t) => t.id === id)?.name ?? '?'
  if (plan.closed.includes(slot))
    return { message: `${slotName(slot)}에는 학교 전체가 수업하지 않아요.` }
  const off = unit.teacherIds.find((t) => plan.teacherOff[t]?.includes(slot))
  if (off !== undefined) return { message: `${teacher(off)} 선생님이 수업할 수 없는 시간이에요.` }

  const mine = resourcesOf(unit, names.homeRooms)
  const hits = here.flatMap((piece) => {
    const shared = resourcesOf(piece.unit, names.homeRooms).find((r) => mine.includes(r))
    return shared ? [{ piece, shared }] : []
  })
  const [hit] = hits
  if (!hit) return {}
  const other = hit.piece.unit
  const same = sameTeaching(other, unit)
  if (same && hits.length === 1 && unit.roomId !== null && other.roomId === unit.roomId)
    return { joins: hit.piece }
  const id = Number(hit.shared.slice(1))
  const who =
    hit.shared[0] === 't'
      ? `${teacher(id)} 선생님이`
      : `${names.rooms.find((r) => r.id === id)?.name ?? '?'}에`
  const where = other.groupIds.map((g) => names.groups.find((x) => x.id === g)?.code).join(', ')
  return {
    message: `${who} 같은 시간에 ${where} 수업이 있어요.${same ? ' 합반이면 두 반에 같은 교실을 적어 주세요.' : ''}`,
  }
}

/** 칸 여러 개를 한 번에 고친다. 빈 글자는 지우기 */
export function editCells(plan: Plan, edits: Edit[], names: Names): Plan {
  const slots = piecesOf(plan)
  const touched = new Map<string, { unit: Unit; change: number }>()
  const touch = (unit: Unit, change: number) => {
    const key = unitKey(unit)
    const old = touched.get(key)
    touched.set(key, { unit, change: (old?.change ?? 0) + change })
  }
  const add = (piece: Piece) => {
    slots[piece.slot]!.push(piece)
    touch(piece.unit, 1)
  }
  const remove = (piece: Piece) => {
    slots[piece.slot] = slots[piece.slot]!.filter((p) => p !== piece)
    touch(piece.unit, -1)
  }

  const waiting = new Map(Object.entries(plan.typed ?? {}))
  const fresh = new Map<string, string>()
  for (const { groupId, slot, text } of edits) {
    const key = cellKey(groupId, slot)
    waiting.delete(key)
    fresh.delete(key)
    const old = slots[slot]!.find((p) => p.unit.groupIds.includes(groupId))
    if (old) {
      remove(old)
      const groupIds = old.unit.groupIds.filter((g) => g !== groupId)
      if (groupIds.length) add({ ...old, unit: { ...old.unit, groupIds } })
    }
    if (text.trim()) fresh.set(key, text.trim())
  }

  // 다 지운 뒤에 넣어야 붙여넣는 칸끼리 자리를 바꿔도 겹치지 않는다. 겹쳐서 못 넣던 칸도 다시 해 본다
  const typed: NonNullable<Plan['typed']> = {}
  for (const [key, value] of [...fresh, ...waiting]) {
    const [groupId, slot] = key.split(':').map(Number) as [number, number]
    const here = slots[slot]!
    if (here.some((p) => p.unit.groupIds.includes(groupId))) continue
    let entry = value
    if (typeof entry === 'string') {
      const lessons = [...plan.lessons, ...slots.flat().map((p) => p.unit)]
      const parsed = parseEntry(entry, groupId, names, lessons)
      if (parsed.error !== undefined) {
        typed[key] = entry
        continue
      }
      entry = parsed.entry
    }
    const unit = newUnit(groupId, entry, names)
    const { message, joins } = check(plan, here, unit, slot, names)
    if (message !== undefined) typed[key] = entry
    else if (joins) {
      remove(joins)
      const groupIds = [...joins.unit.groupIds, groupId].sort((a, b) => a - b)
      add({ ...joins, unit: { ...unit, groupIds } })
    } else add({ unit, slot, fixed: false })
  }

  const next = rebuild(plan, slots, touched)
  delete next.typed
  return Object.keys(typed).length ? { ...next, typed } : next
}

/** 칸이 달라진 수업만 묶음과 배치를 다시 만든다. 이어진 칸은 한 묶음이 된다 */
function rebuild(
  plan: Plan,
  slots: Piece[][],
  touched: Map<string, { unit: Unit; change: number }>,
): Plan {
  let id = Math.max(0, ...plan.lessons.map((l) => l.id))
  let lessons = plan.lessons
  const placed = { ...plan.placed }
  const fixed = new Set(plan.fixed)
  for (const [key, { unit, change }] of touched) {
    const old = lessons.filter((l) => unitKey(l) === key)
    const cards = cardsOf(old)
    const left = cards
      .filter((c) => placed[c.id] === undefined)
      .map((c) => c.size)
      .sort((a, b) => b - a)
    // 목록에만 있고 아직 못 놓은 시수가 있으면 그만큼을 손으로 놓은 것으로 본다
    for (let n = change; n > 0 && left.length; n--)
      if (left[left.length - 1]! > 1) left[left.length - 1]!--
      else left.pop()
    for (const c of cards) {
      delete placed[c.id]
      fixed.delete(c.id)
    }

    const runs: { start: number; size: number; fixed: boolean }[] = []
    for (const piece of slots.flat().filter((p) => unitKey(p.unit) === key)) {
      const last = runs.at(-1)
      if (last && last.start + last.size === piece.slot && spanOf(last.start, last.size + 1)) {
        last.size++
        last.fixed ||= piece.fixed
      } else runs.push({ start: piece.slot, size: 1, fixed: piece.fixed })
    }
    const blocks = [...runs, ...left.map((size) => ({ start: -1, size, fixed: false }))].sort(
      (a, b) => b.size - a.size,
    )
    const [first] = old
    if (!blocks.length) {
      lessons = lessons.filter((l) => !old.includes(l))
      continue
    }
    const lesson: PlanLesson = {
      ...unit,
      id: first?.id ?? ++id,
      blocks: blocks.map((b) => b.size),
    }
    blocks.forEach((b, i) => {
      if (b.start === -1) return
      placed[`${lesson.id}-${i}`] = b.start
      if (b.fixed) fixed.add(`${lesson.id}-${i}`)
    })
    lessons = first
      ? lessons
          .filter((l) => l === first || !old.includes(l))
          .map((l) => (l === first ? lesson : l))
      : [...lessons, lesson]
  }
  return { ...plan, lessons, placed, fixed: [...fixed] }
}

// ---------- 화면에 그릴 칸 ----------
export type SheetCell = {
  /** 고치거나 복사할 때 쓰는 글자 */
  text: string
  subject: string
  rest: string
  /** 있으면 아직 시간표에 들어가지 않은 칸 */
  problem?: string
}

export function sheetCells(plan: Plan, names: Names): Map<string, SheetCell> {
  const cells = new Map<string, SheetCell>()
  const slots = piecesOf(plan)
  const show = (entry: CellEntry, problem?: string): SheetCell => {
    const subject = entryText({ ...entry, teacherIds: [], roomId: null }, names)
    const text = entryText(entry, names)
    return { text, subject, rest: text.slice(subject.length + 1), problem }
  }
  for (const { unit, slot } of slots.flat())
    for (const g of unit.groupIds) cells.set(cellKey(g, slot), show(unit))
  for (const [key, value] of Object.entries(plan.typed ?? {})) {
    if (cells.has(key)) continue
    const [groupId, slot] = key.split(':').map(Number) as [number, number]
    const parsed: Parsed =
      typeof value === 'string' ? parseEntry(value, groupId, names, plan.lessons) : { entry: value }
    if (parsed.error !== undefined)
      cells.set(key, {
        text: String(value),
        subject: String(value),
        rest: '',
        problem: parsed.error,
      })
    else {
      const unit = newUnit(groupId, parsed.entry, names)
      const { message } = check(plan, slots[slot]!, unit, slot, names)
      cells.set(key, show(unit, message ?? '지금은 넣을 수 있어요. 칸을 다시 입력해 주세요.'))
    }
  }
  return cells
}

/** 표에 적었지만 시간표에 들어가지 못한 칸 수 */
export const problemCount = (plan: Plan, names: Names) =>
  plan.typed ? [...sheetCells(plan, names).values()].filter((c) => c.problem).length : 0

// ---------- 복사·붙여넣기 ----------
/** 엑셀이 클립보드에 넣는 글자. 줄바꿈이 든 칸은 따옴표로 싸여 있다 */
export function parseTable(raw: string): string[][] {
  const rows: string[][] = [[]]
  let cell = ''
  let quoted = false
  const end = () => {
    rows.at(-1)!.push(cell)
    cell = ''
  }
  const text = raw.replace(/\r\n?/g, '\n').replace(/\n$/, '')
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (text[i + 1] === '"') cell += text[++i]!
      else quoted = false
    } else if (ch === '"' && !cell) quoted = true
    else if (ch === '\t') end()
    else if (ch === '\n') {
      end()
      rows.push([])
    } else cell += ch
  }
  end()
  return rows
}

/** '1-3', '1학년 3반', '103'. 엑셀이 날짜로 바꿔 버린 '01월 03일'도 읽는다 */
function classNumber(label: string): string | null {
  const text = label.trim()
  const m =
    /^(\d)\s*(?:-|학년)\s*(\d{1,2})\s*반?$/.exec(text) ??
    /^(\d)(\d{2})$/.exec(text) ??
    /^0?(\d)월\s*0?(\d{1,2})일$/.exec(text)
  return m && `${m[1]}-${Number(m[2])}`
}

/** 머리글 줄(요일·교시)에서 열마다 몇 번째 시간인지 읽는다. 머리글이 없으면 월1부터 차례로 */
function columnSlots(head: string[][], from: number, width: number): (number | null)[] {
  const days: (number | undefined)[] = []
  const periods: (number | undefined)[] = []
  for (const row of head)
    for (let c = from; c < width; c++) {
      const text = row[c]?.trim() ?? ''
      const day = /^([월화수목금토일])(?:요일)?\s*(?:(\d{1,2})(?:교시)?)?$/.exec(text)
      const period = day?.[2] ?? /^(\d{1,2})(?:교시)?$/.exec(text)?.[1]
      if (day) days[c] = '월화수목금토일'.indexOf(day[1]!) + 1
      if (period) periods[c] = Number(period)
    }
  const hasDay = days.some(Boolean)
  const hasPeriod = periods.some(Boolean)
  let day = 1
  let period = 0
  return Array.from({ length: width }, (_, c) => {
    if (c < from) return null
    if (!hasDay && !hasPeriod) return c - from < SLOTS ? c - from : null
    if (hasPeriod && !periods[c]) return null
    const before = period
    if (days[c] && (days[c] !== day || !before)) {
      day = days[c]!
      period = 0
    }
    period = periods[c] ?? period + 1
    if (!hasDay && period <= before) day++
    return day <= 5 && period >= 1 && period <= PERIODS ? slotOf(day, period) : null
  })
}

export type Range = { top: number; bottom: number; left: number; right: number }

/**
 * 붙여넣은 표를 칸마다 나눈다. 학급 이름이 있는 표면 이름과 요일·교시로 자리를 찾고, 없으면 고른 칸부터 채운다.
 * skipped 는 표 밖이라 넣지 못한 칸 수
 */
export function pasteEdits(
  raw: string,
  range: Range,
  groups: Names['groups'],
): { edits: Edit[]; skipped: number } {
  const table = parseTable(raw)
  const width = Math.max(...table.map((r) => r.length))
  const edits: Edit[] = []
  let skipped = 0
  const put = (groupId: number | undefined, slot: number | null | undefined, text: string) => {
    if (groupId !== undefined && slot != null && slot < SLOTS) edits.push({ groupId, slot, text })
    else if (text.trim()) skipped++
  }

  const byNumber = new Map(groups.map((g) => [classNumber(g.code) ?? g.code, g.id]))
  const counts = [0, 1, 2].map(
    (c) => table.filter((row) => classNumber(row[c] ?? '') !== null).length,
  )
  const label = counts.indexOf(Math.max(...counts))
  if (width > 1 && counts[label]) {
    const isClass = (row: string[]) => classNumber(row[label] ?? '') !== null
    const first = table.findIndex(isClass)
    const slots = columnSlots(table.slice(0, first), label + 1, width)
    for (let r = first; r < table.length; r++) {
      const row = [...table[r]!]
      if (!isClass(row)) continue
      // 과목 줄 아래에 교사 줄이 따로 있는 표: 학급 이름이 빈 줄은 윗줄에 이어 붙인다
      while (table[r + 1] && !table[r + 1]![label]?.trim()) {
        const more = table[++r]!
        for (let c = label + 1; c < width; c++) row[c] = `${row[c] ?? ''} ${more[c] ?? ''}`.trim()
      }
      const groupId = byNumber.get(classNumber(row[label]!)!)
      for (let c = label + 1; c < width; c++) {
        // 학급이 맞으면 표에 없는 열(담임, 비고, 8교시)은 조용히 넘기지 않고 센다
        if (groupId !== undefined && slots[c] == null && !row[c]?.trim()) continue
        put(groupId, slots[c], row[c] ?? '')
      }
    }
    return { edits, skipped }
  }

  if (table.length === 1 && width === 1) {
    for (let r = range.top; r <= range.bottom; r++)
      for (let s = range.left; s <= range.right; s++) put(groups[r]?.id, s, table[0]![0]!)
    return { edits, skipped }
  }
  table.forEach((row, r) => {
    for (let c = 0; c < width; c++) put(groups[range.top + r]?.id, range.left + c, row[c] ?? '')
  })
  return { edits, skipped }
}
