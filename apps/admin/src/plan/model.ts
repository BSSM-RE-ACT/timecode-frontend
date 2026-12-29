import type { BaseSlotRead, PlanSlot } from '@timecode/api'

/**
 * 새 학기 시간표 짜기의 자료와 겹침 규칙. 겹침 규칙의 정본은 백엔드 conflict.py 이고 저장할 때 다시 검사한다.
 * 시간은 0~34 숫자 하나로 다룬다 (월1 = 0, 월2 = 1, … 금7 = 34).
 */
export const DAYS = 5
export const PERIODS = 7
export const SLOTS = DAYS * PERIODS
/** 4교시 다음이 점심이라 이어지는 수업이 걸치지 않게 한다 */
const LUNCH_AFTER = 4
export const MAX_BLOCK = LUNCH_AFTER

const WEEKDAYS = ['월', '화', '수', '목', '금']
export const slotOf = (weekday: number, period: number) => (weekday - 1) * PERIODS + period - 1
export const dayOf = (slot: number) => Math.floor(slot / PERIODS)
export const periodOf = (slot: number) => (slot % PERIODS) + 1
export const slotName = (slot: number) => `${WEEKDAYS[dayOf(slot)]} ${periodOf(slot)}교시`

export type PlanLesson = {
  id: number
  /** 둘 이상이면 합반 */
  groupIds: number[]
  subjectId: number
  /** 둘 이상이면 함께 가르치는 수업 */
  teacherIds: number[]
  /** null 이면 홈교실 */
  roomId: number | null
  /** [3, 1] = 3교시 이어서 한 번, 1교시 한 번 */
  blocks: number[]
}

/** 표의 칸 하나에 적은 수업. roomId 가 null 이면 홈교실 */
export type CellEntry = Pick<PlanLesson, 'subjectId' | 'teacherIds' | 'roomId'>

export type Plan = {
  termId: number
  lessons: PlanLesson[]
  /** 학교 전체가 수업하지 않는 시간 */
  closed: number[]
  /** 교사 id → 수업할 수 없는 시간 */
  teacherOff: Record<number, number[]>
  /** 카드 id → 시작 시간. 없으면 아직 못 넣은 수업 */
  placed: Record<string, number>
  /** 자동 배치가 옮기지 않는 카드 */
  fixed: string[]
  /** '학급:시간' → 표에 적었지만 못 넣은 칸. 누구인지 모르면 적은 글자 그대로, 겹친 것이면 수업 */
  typed?: Record<string, string | CellEntry>
}

export type HomeRooms = ReadonlyMap<number, number | null>

/** 시간표에 한 번 놓이는 덩어리 */
export type Card = { id: string; lesson: PlanLesson; size: number }

export const cardsOf = (lessons: PlanLesson[]): Card[] =>
  lessons.flatMap((lesson) =>
    lesson.blocks.map((size, i) => ({ id: `${lesson.id}-${i}`, lesson, size })),
  )

export const hoursOf = (lesson: PlanLesson) => lesson.blocks.reduce((a, b) => a + b, 0)

export const emptyPlan = (termId: number): Plan => ({
  termId,
  lessons: [],
  closed: [],
  teacherOff: {},
  placed: {},
  fixed: [],
})

/** '3+1' → [3, 1]. 읽을 수 없으면 null */
export function parseBlocks(text: string): number[] | null {
  const parts = text.split(/[+,\s]+/).filter(Boolean)
  const blocks = parts.map(Number)
  const ok = blocks.every((n) => Number.isInteger(n) && n >= 1 && n <= MAX_BLOCK)
  if (!parts.length || !ok || blocks.reduce((a, b) => a + b, 0) > SLOTS) return null
  return blocks.sort((a, b) => b - a)
}

/** 시작 시간부터 size 교시. 하루나 점심시간을 넘으면 null */
export function spanOf(start: number, size: number): number[] | null {
  if (start < 0 || start >= SLOTS) return null
  const first = periodOf(start)
  const last = first + size - 1
  if (last > PERIODS || (first <= LUNCH_AFTER && last > LUNCH_AFTER)) return null
  return Array.from({ length: size }, (_, i) => start + i)
}

// ---------- 기본 시간표에서 불러오기 ----------
const ids = (list: number[]) => [...new Set(list)].sort((a, b) => a - b)

/** day에 쓰는 정규 시간표를 수업 목록과 배치로 바꾼다. 같은 시간·교사·과목·교실이면 합반으로 본다. */
export function planFromSlots(
  termId: number,
  slots: BaseSlotRead[],
  day: string,
  homeRooms: HomeRooms,
): Plan {
  type Piece = Omit<PlanLesson, 'id' | 'blocks'> & { slot: number }
  const pieces = new Map<string, Piece>()
  for (const s of slots) {
    if (s.period_number > PERIODS) continue
    if (s.effective_from > day || (s.effective_to !== null && s.effective_to < day)) continue
    const slot = slotOf(s.weekday, s.period_number)
    const piece: Piece = {
      slot,
      groupIds: ids(s.group_ids),
      subjectId: s.subject_id,
      teacherIds: ids(s.teacher_ids),
      roomId: s.room_id,
    }
    const shared = piece.teacherIds.length > 0 && piece.roomId !== null
    const key = shared
      ? [slot, piece.subjectId, piece.teacherIds, piece.roomId].join('|')
      : `slot${s.id}`
    const same = pieces.get(key)
    if (same) same.groupIds = ids([...same.groupIds, ...piece.groupIds])
    else pieces.set(key, piece)
  }

  const lessons = new Map<string, { lesson: PlanLesson; starts: number[] }>()
  const sorted = [...pieces.values()].sort((a, b) => a.slot - b.slot)
  for (const { slot, ...piece } of sorted) {
    // 홈교실을 직접 적어 둔 칸도 비워 둔 칸과 같은 수업이다
    if (piece.groupIds.length === 1 && piece.roomId === (homeRooms.get(piece.groupIds[0]!) ?? null))
      piece.roomId = null
    const key = JSON.stringify([piece.groupIds, piece.subjectId, piece.teacherIds, piece.roomId])
    let found = lessons.get(key)
    if (!found) {
      found = { lesson: { id: lessons.size + 1, ...piece, blocks: [] }, starts: [] }
      lessons.set(key, found)
    }
    const { blocks } = found.lesson
    const start = found.starts.at(-1)
    const size = blocks.at(-1) ?? 0
    if (start !== undefined && start + size === slot && spanOf(start, size + 1))
      blocks[blocks.length - 1] = size + 1
    else {
      found.starts.push(slot)
      blocks.push(1)
    }
  }

  const plan = emptyPlan(termId)
  for (const { lesson, starts } of lessons.values()) {
    const order = lesson.blocks
      .map((size, i) => ({ size, start: starts[i]! }))
      .sort((a, b) => b.size - a.size || a.start - b.start)
    lesson.blocks = order.map((o) => o.size)
    order.forEach((o, i) => (plan.placed[`${lesson.id}-${i}`] = o.start))
    plan.lessons.push(lesson)
  }
  const used = new Set(sorted.map((p) => p.slot))
  if (used.size)
    plan.closed = Array.from({ length: SLOTS }, (_, i) => i).filter((i) => !used.has(i))
  return plan
}

/** 저장할 기본 시간표 칸. 이어지는 수업은 교시마다 한 칸 */
export function toPlanSlots(plan: Plan): PlanSlot[] {
  return cardsOf(plan.lessons).flatMap(({ id, lesson, size }) => {
    const start = plan.placed[id]
    if (start === undefined) return []
    return (spanOf(start, size) ?? []).map((slot) => ({
      weekday: dayOf(slot) + 1,
      period_number: periodOf(slot),
      subject_id: lesson.subjectId,
      room_id: lesson.roomId,
      group_ids: lesson.groupIds,
      teacher_ids: lesson.teacherIds,
    }))
  })
}

/** 수업이 차지하는 것: g학급, t교사, r교실 */
export function resourcesOf(
  lesson: Pick<PlanLesson, 'groupIds' | 'teacherIds' | 'roomId'>,
  homeRooms: HomeRooms,
): string[] {
  const rooms =
    lesson.roomId !== null
      ? [lesson.roomId]
      : lesson.groupIds.flatMap((g) => homeRooms.get(g) ?? [])
  return [
    ...lesson.groupIds.map((g) => `g${g}`),
    ...lesson.teacherIds.map((t) => `t${t}`),
    ...new Set(rooms.map((r) => `r${r}`)),
  ]
}

// ---------- 배치판 ----------
export type Move = { card: number; to: number }
export type Blocked =
  | { kind: 'edge' }
  | { kind: 'closed' }
  | { kind: 'off'; teacherId: number }
  | { kind: 'busy'; cards: number[] }

/** 학급·교사·교실마다 어느 시간에 어떤 카드가 있는지. 카드는 cards 배열의 번호로 다룬다. */
export class Grid {
  readonly cards: Card[]
  readonly index: ReadonlyMap<string, number>
  readonly fixed: boolean[]
  /** 카드의 시작 시간. 못 넣었으면 -1 */
  readonly at: number[]
  /** 자원(g학급, t교사, r교실) → 시간별 카드 번호, 비었으면 -1 */
  readonly rows = new Map<string, number[]>()
  readonly resources: string[][]
  private readonly plan: Plan
  private readonly closed: ReadonlySet<number>
  private readonly off: ReadonlyMap<number, ReadonlySet<number>>
  private readonly cardRows: number[][][]
  /** 카드마다 겹침을 빼고 시작할 수 있는 시간 */
  readonly starts: number[][]

  constructor(plan: Plan, homeRooms: HomeRooms) {
    this.plan = plan
    this.closed = new Set(plan.closed)
    this.off = new Map(Object.entries(plan.teacherOff).map(([id, s]) => [Number(id), new Set(s)]))
    this.cards = cardsOf(plan.lessons)
    this.index = new Map(this.cards.map((c, i) => [c.id, i]))
    const fixed = new Set(plan.fixed)
    this.fixed = this.cards.map((c) => fixed.has(c.id))
    this.at = this.cards.map(() => -1)
    this.resources = this.cards.map(({ lesson }) => resourcesOf(lesson, homeRooms))
    this.cardRows = this.resources.map((keys) =>
      keys.map((key) => {
        let row = this.rows.get(key)
        if (!row) this.rows.set(key, (row = Array<number>(SLOTS).fill(-1)))
        return row
      }),
    )
    this.starts = this.cards.map((_, c) =>
      Array.from({ length: SLOTS }, (_, s) => s).filter((s) => !this.wall(c, s)),
    )

    // 조건을 바꾸면 맞지 않게 된 배치가 있을 수 있다. 고정한 것부터 놓고 안 되는 것은 뺀다
    const order = this.cards.map((_, i) => i).sort((a, b) => +this.fixed[b]! - +this.fixed[a]!)
    for (const c of order) {
      const start = plan.placed[this.cards[c]!.id]
      if (start !== undefined && !this.blocked(c, start)) this.put(c, start)
      else this.fixed[c] = false
    }
  }

  /** 다른 수업과 상관없이 안 되는 이유 */
  private wall(card: number, start: number): Blocked | null {
    const { lesson, size } = this.cards[card]!
    const span = spanOf(start, size)
    if (!span) return { kind: 'edge' }
    if (span.some((s) => this.closed.has(s))) return { kind: 'closed' }
    const teacherId = lesson.teacherIds.find((t) => span.some((s) => this.off.get(t)?.has(s)))
    return teacherId === undefined ? null : { kind: 'off', teacherId }
  }

  /** 그 자리에 있어서 부딪히는 카드들 (자기 자신은 뺀다) */
  hits(card: number, start: number): number[] {
    const found: number[] = []
    const { size } = this.cards[card]!
    for (const row of this.cardRows[card]!)
      for (let s = start; s < start + size; s++) {
        const c = row[s]!
        if (c !== -1 && c !== card && !found.includes(c)) found.push(c)
      }
    return found
  }

  blocked(card: number, start: number): Blocked | null {
    const wall = this.wall(card, start)
    if (wall) return wall
    const cards = this.hits(card, start)
    return cards.length ? { kind: 'busy', cards } : null
  }

  put(card: number, start: number) {
    this.fill(card, start, card)
    this.at[card] = start
  }
  take(card: number) {
    this.fill(card, this.at[card]!, -1)
    this.at[card] = -1
  }
  private fill(card: number, start: number, value: number) {
    const end = start + this.cards[card]!.size
    for (const row of this.cardRows[card]!) for (let s = start; s < end; s++) row[s] = value
  }

  /**
   * card를 to로 옮기고, 거기 있던 수업은 card가 있던 자리로 보낸다.
   * 되면 옮긴 채로 원래 자리들을 돌려주고(undo에 넘기면 되돌아간다), 안 되면 null.
   */
  swap(card: number, to: number): Move[] | null {
    const from = this.at[card]!
    if (from === -1 || from === to || !this.starts[card]!.includes(to)) return null
    const others = this.hits(card, to)
    if (others.some((c) => this.fixed[c])) return null
    const before: Move[] = [card, ...others].map((c) => ({ card: c, to: this.at[c]! }))
    // 자리째 맞바꾸고, 길이가 달라 안 되면 시작 시간을 맞춰 본다
    const ways = [others.map((c) => this.at[c]! - to + from)]
    if (others.length === 1) ways.push([from])
    for (const way of ways) {
      before.forEach((m) => this.take(m.card))
      this.put(card, to)
      const ok = others.every((c, i) => {
        const start = way[i]!
        if (!this.starts[c]!.includes(start) || this.hits(c, start).length) return false
        this.put(c, start)
        return true
      })
      if (ok) return before
      this.undo(before)
    }
    return null
  }

  undo(before: Move[]) {
    for (const m of before) if (this.at[m.card] !== -1) this.take(m.card)
    for (const m of before) if (m.to !== -1) this.put(m.card, m.to)
  }

  unplaced(): number[] {
    return this.at.flatMap((s, c) => (s === -1 ? [c] : []))
  }

  /** 지금 배치를 담은 새 계획 */
  toPlan(): Plan {
    const placed: Plan['placed'] = {}
    this.at.forEach((s, c) => s !== -1 && (placed[this.cards[c]!.id] = s))
    const fixed = this.cards.filter((_, c) => this.fixed[c]).map((c) => c.id)
    return { ...this.plan, placed, fixed }
  }
}

/** 수업이나 조건을 고친 뒤 맞지 않게 된 배치를 뺀다 */
export const tidy = (plan: Plan, homeRooms: HomeRooms): Plan => new Grid(plan, homeRooms).toPlan()

/** 수업 하나를 고치거나(같은 id) 더한다. 묶음이 달라지면 그 수업의 배치는 비운다. */
export function saveLesson(plan: Plan, lesson: PlanLesson): Plan {
  const old = plan.lessons.find((l) => l.id === lesson.id)
  if (!old) return { ...plan, lessons: [...plan.lessons, lesson] }
  const lessons = plan.lessons.map((l) => (l === old ? lesson : l))
  if (old.blocks.join() === lesson.blocks.join()) return { ...plan, lessons }
  return { ...dropCards(plan, lesson.id), lessons }
}

/**
 * lesson 에 새로 더하는 학급마다, 거기 이미 있는 같은 수업 (학급 → 수업).
 * 과목과 교사가 같은 것을 먼저 찾고, 없으면 그 학급에 하나뿐인 같은 과목 수업으로 본다.
 */
export function twinsOf(
  plan: Plan,
  lesson: PlanLesson,
  groupIds: number[],
): Map<number, PlanLesson> {
  const twins = new Map<number, PlanLesson>()
  for (const g of groupIds) {
    if (lesson.groupIds.includes(g)) continue
    const same = plan.lessons.filter(
      (l) => l.id !== lesson.id && l.groupIds.includes(g) && l.subjectId === lesson.subjectId,
    )
    const taught = same.filter((l) => ids(l.teacherIds).join() === ids(lesson.teacherIds).join())
    const twin =
      taught.find((l) => l.roomId === lesson.roomId) ??
      taught[0] ??
      (same.length === 1 ? same[0] : undefined)
    if (twin) twins.set(g, twin)
  }
  return twins
}

/**
 * 창에서 고친 수업을 고른 학급에 모두 적용한다. 더한 학급에 같은 수업이 있으면 그것을 바꾸고,
 * 없으면 새로 만든다. 그대로 두고 더하기만 하면 그 학급만 같은 수업이 둘이 된다.
 */
export function editLesson(
  plan: Plan,
  lesson: PlanLesson,
  values: Omit<PlanLesson, 'id' | 'groupIds'>,
  groupIds: number[],
  /** 같은 시간에 함께 듣는 합반인지 */
  together: boolean,
): Plan {
  const sorted = ids(groupIds)
  const twins = twinsOf(plan, lesson, sorted)
  // 고치던 수업은 원래 학급이 물려받아 놓인 자리를 지킨다
  const heir = sorted.find((g) => lesson.groupIds.includes(g)) ?? sorted[0]!
  const reused = new Map<number, number>()
  let next = plan
  for (const [g, twin] of twins) {
    if (!together && g !== heir && twin.groupIds.length === 1) reused.set(g, twin.id)
    else next = leaveLesson(next, twin.id, g)
  }
  if (together) return saveLesson(next, { ...values, id: lesson.id, groupIds: sorted })
  for (const g of sorted) {
    const id = g === heir ? lesson.id : (reused.get(g) ?? nextId(next))
    next = saveLesson(next, { ...values, id, groupIds: [g] })
  }
  return next
}

/** 수업에서 한 학급을 뺀다. 남는 학급이 없으면 수업도 지운다 */
function leaveLesson(plan: Plan, id: number, groupId: number): Plan {
  const lesson = plan.lessons.find((l) => l.id === id)
  if (!lesson) return plan
  const groupIds = lesson.groupIds.filter((g) => g !== groupId)
  return groupIds.length ? saveLesson(plan, { ...lesson, groupIds }) : removeLesson(plan, id)
}

export const removeLesson = (plan: Plan, id: number): Plan => ({
  ...dropCards(plan, id),
  lessons: plan.lessons.filter((l) => l.id !== id),
})

function dropCards(plan: Plan, lessonId: number): Plan {
  const keep = (card: string) => !card.startsWith(`${lessonId}-`)
  return {
    ...plan,
    placed: Object.fromEntries(Object.entries(plan.placed).filter(([id]) => keep(id))),
    fixed: plan.fixed.filter(keep),
  }
}

export const nextId = (plan: Plan) => Math.max(0, ...plan.lessons.map((l) => l.id)) + 1

// ---------- 넣기 전에 알 수 있는 문제 ----------
export type Shortage = { resource: string; hours: number; room: number }

/** 시수가 쓸 수 있는 시간보다 많은 학급·교사·교실. 이러면 어떻게 놓아도 다 들어가지 않는다. */
export function shortages(plan: Plan, homeRooms: HomeRooms): Shortage[] {
  const grid = new Grid({ ...plan, placed: {}, fixed: [] }, homeRooms)
  const hours = new Map<string, number>()
  grid.cards.forEach((card, c) => {
    for (const r of grid.resources[c]!) hours.set(r, (hours.get(r) ?? 0) + card.size)
  })
  const closed = new Set(plan.closed)
  return [...hours].flatMap(([resource, n]) => {
    const off = resource[0] === 't' ? (plan.teacherOff[Number(resource.slice(1))] ?? []) : []
    const room = SLOTS - new Set([...closed, ...off]).size
    return n > room ? [{ resource, hours: n, room }] : []
  })
}
