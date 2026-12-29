import type {
  BoardCell,
  BoardRead,
  CellRef,
  CellSwap,
  ChangeCreate,
  ChangeRead,
  DayScheduleRead,
  HolidayRead,
  ImportBatchRead,
  IssueCode,
  IssueRead,
  LessonRead,
  LockCreate,
  LockRead,
  LogRead,
  PeriodSetRead,
  SwapBatch,
  SwapCandidates,
  SwapStep,
  SwapTarget,
  VersionedCellRef,
} from '../src/admin-schedule'
import { EMPTY_CELL } from '../src/admin-schedule'
import {
  AFTERSCHOOL_BLOCKS,
  blockOf,
  periodName,
  type BlockChangeCreate,
  type CourseRead,
  type CourseUpdate,
  type CourseWrite,
  type SessionWrite,
} from '../src/afterschool'
import { AFTERSCHOOL_PERIODS, seedCourses } from './afterschool-seed'
import sample from './data/sample-timetable.json'

/**
 * 관리자 시간표 목의 상태와 규칙. 새로고침하면 처음으로 돌아간다.
 * 규칙은 백엔드 overlay.py·conflict.py·swap.py 를 화면 개발에 필요한 만큼만 옮긴 것이라
 * 정본은 항상 백엔드다 (분반 처리는 없다).
 */

export class MockError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly conflicts?: IssueRead[],
  ) {
    super(message)
  }
}

type SampleLesson = {
  subject: { id: number } | null
  teachers: { id: number }[]
  room: { id: number } | null
}
type SampleCell = SampleLesson & {
  period_number: number
  status: string
  changed: boolean
  original: SampleLesson | null
}
type Entity = 'change' | 'slot_lock' | 'holiday' | 'day_schedule'
type Row = { id: number } & Record<string, unknown>
type StoredLog = Omit<LogRead, 'can_revert' | 'entity'> & { entity: Entity; op: number }
type Op = { id: number; undone: boolean; stack: boolean }

const DAY_MS = 86_400_000
const parse = (s: string) => new Date(`${s}T00:00:00Z`)
export const addDays = (s: string, n: number) =>
  new Date(parse(s).getTime() + n * DAY_MS).toISOString().slice(0, 10)
/** 1=월 ~ 7=일 */
const weekday = (s: string) => parse(s).getUTCDay() || 7
export const mondayOf = (s: string) => addDays(s, 1 - weekday(s))
/** 휴일·교시표는 날짜가 키라서 로그의 숫자 id 로 20261225 꼴을 쓴다 */
const dateId = (s: string) => Number(s.replaceAll('-', ''))

const lesson = (l: SampleLesson): LessonRead => ({
  subject_id: l.subject?.id ?? null,
  teacher_ids: l.teachers.map((t) => t.id),
  room_id: l.room?.id ?? null,
})
const hasLesson = (c: BoardCell | undefined): c is BoardCell =>
  !!c && (c.status === 'normal' || c.status === 'changed')
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

const place = ({ date, period_number, group_id }: CellRef): CellRef => ({
  date,
  period_number,
  group_id,
})
const sameCell = (a: CellRef, b: CellRef) => same(place(a), place(b))

const STALE = '다른 사람이 먼저 수정했습니다. 새로고침 후 다시 시도하세요'
/** 과목·교사·교실이 모두 같으면 합반이라 한 수업으로 본다 (conflict.py _same_lesson) */
const clashes = (hit: BoardCell[]) =>
  hit.some(
    (c) =>
      c.room_id === null ||
      !same(
        [c.subject_id, c.teacher_ids, c.room_id],
        [hit[0]!.subject_id, hit[0]!.teacher_ids, hit[0]!.room_id],
      ),
  ) && hit.length > 1

const SCOPE_RANK = { group: 0, teacher: 1, all: 2 }
const sampleGroups = sample.timetables.groups as unknown as Record<
  string,
  { date: string; cells: SampleCell[] }[]
>
const BATCH_ROWS = { 기본시간표: 392, 교사: 17 }

export class ScheduleDb {
  tables: Record<Entity, Map<number, Row>> = {
    change: new Map(),
    slot_lock: new Map(),
    holiday: new Map(),
    day_schedule: new Map(),
  }
  logs: StoredLog[] = []
  ops: Op[] = []
  batches: ImportBatchRead[]
  /** 매주 바꾼 교실 (mocks/plan.ts). 나중 것이 이긴다 */
  rooms: {
    batch: number
    from: string
    weekday: number
    period: number
    group: number
    room_id: number
  }[] = []
  /** 묶음을 되돌릴 때 함께 할 일 */
  onRevert = new Map<number, () => void>()
  periodSets: PeriodSetRead[]
  /** 방과후 강좌. 편성은 되돌리기·이력에 넣지 않았다 */
  courses: CourseRead[] = seedCourses()
  private seq = 1000
  private readonly user = { id: 1, name: '박서연' }

  constructor(readonly today: string) {
    const short = (sample.periods as PeriodSetRead['periods']).slice(0, 4)
    const common = { term_id: sample.term.id, version: 1 }
    this.periodSets = [
      { id: 1, ...common, name: '기본', periods: [...sample.periods, ...AFTERSCHOOL_PERIODS] },
      { id: 2, ...common, name: '단축', periods: sample.periods },
      { id: 3, ...common, name: '시험', periods: short },
    ]
    this.batches = [
      {
        id: 12,
        user_name: '박서연',
        source: 'web',
        row_counts: BATCH_ROWS,
        committed_at: `${addDays(today, -2)}T11:48:00+09:00`,
        reverted_at: null,
      },
    ]
    this.seed()
  }

  /** 샘플 주의 바뀐 칸을 이번 주로 옮겨 등록해 둔다 (다른 주는 기본 시간표만) */
  private seed() {
    this.write('holiday', null, {
      date: `${this.today.slice(0, 4)}-12-25`,
      name: '성탄절',
      version: 1,
    })
    const monday = mondayOf(this.today)
    const swaps: ChangeCreate[] = []
    for (const [group, days] of Object.entries(sampleGroups))
      days.forEach((day, i) => {
        if (this.isOff(addDays(monday, i))) return
        for (const cell of day.cells.filter((c) => c.changed)) {
          const now = lesson(cell)
          const old = cell.original ? lesson(cell.original) : null
          const base: ChangeCreate = {
            date: addDays(monday, i),
            period_number: cell.period_number,
            scope: 'group',
            group_id: Number(group),
            type: 'cancel',
          }
          if (cell.status === 'cancelled') this.seedChange({ ...base, memo: '교사 출장' })
          else if (cell.status === 'event')
            this.seedChange({ ...base, type: 'event', memo: '체육대회' })
          else if (old && now.subject_id !== old.subject_id)
            swaps.push({
              ...base,
              type: 'swap',
              subject_id: now.subject_id,
              new_teacher_id: now.teacher_ids[0],
              room_id: now.room_id,
            })
          else if (old && !same(now.teacher_ids, old.teacher_ids))
            this.seedChange({ ...base, type: 'substitute', new_teacher_id: now.teacher_ids[0] })
          else this.seedChange({ ...base, type: 'room', room_id: now.room_id })
        }
      })
    for (let i = 0; i + 1 < swaps.length; i += 2) {
      const pair = `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`
      this.seedChange(
        { ...swaps[i]!, swap_pair_id: pair },
        { ...swaps[i + 1]!, swap_pair_id: pair },
      )
    }
    // 경고 예시: 수업이 없는 칸(1-2 목 7교시)에 건 휴강
    const thursday = addDays(monday, 3)
    this.seedChange({
      date: thursday < this.today ? addDays(thursday, 7) : thursday,
      period_number: 7,
      scope: 'group',
      group_id: 2,
      type: 'cancel',
    })
    // 방과후 예시: 기타 합주(화 방과후1)의 교실 변경
    const tuesday = addDays(monday, 1)
    const band = this.courses[2]!
    const spare = sample.rooms.filter((r) => r.is_special)[3]
    if (spare && !this.isOff(tuesday))
      this.seedChange(
        ...this.pair({
          date: tuesday,
          block: 1,
          group_id: band.id,
          type: 'room',
          room_id: spare.id,
        }),
      )
    // 되돌리기 스택은 이번 접속에서 한 일만 쓴다. 이력에는 어제 한 일로 보인다
    this.ops.forEach((op) => (op.stack = false))
    this.logs.forEach((log, i) => {
      const minute = String(i % 60).padStart(2, '0')
      log.created_at = `${addDays(this.today, -1)}T16:${minute}:00+09:00`
    })
  }

  private seedChange(...items: ChangeCreate[]) {
    this.begin()
    items.forEach((item) => this.insertChange(item))
  }

  // ---------- 쓰기 + 로그 ----------
  private begin(stack = true) {
    if (stack) this.ops = this.ops.filter((op) => !(op.stack && op.undone)) // 새 작업이면 redo 는 사라진다
    this.ops.push({ id: ++this.seq, undone: false, stack })
  }

  private log(entity: Entity, before: Row | null, after: Row | null) {
    this.logs.push({
      id: ++this.seq,
      op: this.ops.at(-1)!.id,
      entity,
      entity_id: (after ?? before)!.id,
      action: before ? (after ? 'update' : 'delete') : 'create',
      before,
      after,
      user_id: this.user.id,
      user_name: this.user.name,
      source: 'web',
      created_at: new Date().toISOString(),
    })
  }

  private set(entity: Entity, before: Row | null, after: Row | null) {
    if (after) this.tables[entity].set(after.id, after)
    else this.tables[entity].delete(before!.id)
    this.log(entity, before, after)
  }

  private write(entity: Entity, id: number | null, value: Record<string, unknown>) {
    this.begin()
    const row = {
      ...value,
      id: id ?? (value.date && entity !== 'slot_lock' ? dateId(value.date as string) : ++this.seq),
    }
    this.set(entity, null, row)
    return row
  }

  private insertChange(item: ChangeCreate): ChangeRead {
    const now = new Date().toISOString()
    const change: ChangeRead = {
      period_number: null,
      group_id: null,
      teacher_id: null,
      subject_id: null,
      new_teacher_id: null,
      co_teacher_ids: [],
      room_id: null,
      swap_pair_id: null,
      memo: null,
      ...item,
      id: ++this.seq,
      version: 1,
      created_by: this.user.id,
      source: 'web',
      created_at: now,
      updated_at: now,
    }
    this.set('change', null, change)
    return change
  }

  /** fn 이 실패하면 상태를 전부 되돌린다 */
  private transaction<T>(fn: () => T, rollback = false): T {
    const saved = {
      tables: Object.fromEntries(
        Object.entries(this.tables).map(([k, v]) => [k, new Map(v)]),
      ) as ScheduleDb['tables'],
      logs: [...this.logs],
      ops: this.ops.map((op) => ({ ...op })),
    }
    let done = false
    try {
      const result = fn()
      done = !rollback
      return result
    } finally {
      if (!done) Object.assign(this, saved)
    }
  }

  // ---------- 조회 ----------
  get changes() {
    return [...this.tables.change.values()] as unknown as ChangeRead[]
  }
  get locks() {
    return [...this.tables.slot_lock.values()] as unknown as LockRead[]
  }
  get holidays() {
    return ([...this.tables.holiday.values()] as unknown as HolidayRead[])
      .map(({ date, name, version }) => ({ date, name, version }))
      .sort((a, b) => a.date.localeCompare(b.date))
  }
  get daySchedules() {
    return ([...this.tables.day_schedule.values()] as unknown as DayScheduleRead[])
      .map(({ date, period_set_id, version }) => ({ date, period_set_id, version }))
      .sort((a, b) => a.date.localeCompare(b.date))
  }

  isOff(date: string) {
    return (
      weekday(date) > 5 ||
      date < sample.term.start_date ||
      date > sample.term.end_date ||
      this.tables.holiday.has(dateId(date))
    )
  }

  periodsOf(date: string) {
    const set = this.daySchedules.find((d) => d.date === date)?.period_set_id ?? 1
    return this.periodSets.find((p) => p.id === set)!.periods.map((p) => p.number)
  }

  private isLocked(date: string, cell: BoardCell) {
    const both = [cell, cell.base].filter((x) => x !== null)
    return this.locks.some(
      (l) =>
        l.period_number === cell.period_number &&
        (l.date === null || l.date === date) &&
        (l.weekday === null || l.weekday === weekday(date)) &&
        (l.group_id === null || l.group_id === cell.group_id) &&
        (l.teacher_id === null || both.some((x) => x.teacher_ids.includes(l.teacher_id!))) &&
        (l.room_id === null || both.some((x) => x.room_id === l.room_id)),
    )
  }

  cells(date: string): BoardCell[] {
    if (this.isOff(date)) return []
    const periods = this.periodsOf(date)
    const cells: BoardCell[] = []
    for (const [group, days] of Object.entries(sampleGroups))
      for (const c of days[weekday(date) - 1]?.cells ?? []) {
        const base = lesson(c.original ?? c)
        const moved = this.rooms
          .filter(
            (r) =>
              r.group === Number(group) &&
              r.weekday === weekday(date) &&
              r.period === c.period_number &&
              r.from <= date,
          )
          .at(-1)
        if (moved) base.room_id = moved.room_id
        if (periods.includes(c.period_number))
          cells.push({
            ...base,
            base,
            period_number: c.period_number,
            group_id: Number(group),
            status: 'normal',
            locked: false,
            change_ids: [],
            memo: null,
            version: '',
          })
      }
    for (const course of this.courses)
      for (const s of course.sessions) {
        if (s.weekday !== weekday(date) || date < s.effective_from) continue
        if (s.effective_to && date > s.effective_to) continue
        const base = {
          subject_id: course.id,
          teacher_ids: s.teachers.map((t) => t.id),
          room_id: s.room?.id ?? null,
        }
        for (const period_number of AFTERSCHOOL_BLOCKS[s.block])
          if (periods.includes(period_number))
            cells.push({
              ...base,
              base,
              period_number,
              group_id: course.id,
              status: 'normal',
              locked: false,
              change_ids: [],
              memo: null,
              version: '',
            })
      }
    const todays = this.changes
      .filter((c) => c.date === date)
      .sort(
        (a, b) =>
          SCOPE_RANK[a.scope] - SCOPE_RANK[b.scope] ||
          Number(a.period_number !== null) - Number(b.period_number !== null) ||
          a.id - b.id,
      )
    for (const c of todays) {
      const adds = (c.type === 'swap' || c.type === 'substitute') && c.scope === 'group'
      const exists = cells.some(
        (x) => x.period_number === c.period_number && x.group_id === c.group_id,
      )
      if (adds && c.period_number && c.group_id && c.subject_id && !exists)
        cells.push({
          subject_id: null,
          teacher_ids: [],
          room_id: null,
          base: null,
          period_number: c.period_number,
          group_id: c.group_id,
          status: 'normal',
          locked: false,
          change_ids: [],
          memo: null,
          version: '',
        })
    }
    for (const c of todays) for (const cell of cells) if (matches(c, cell)) apply(cell, c)
    const versions = new Map(todays.map((c) => [c.id, c.version]))
    for (const cell of cells) {
      cell.locked = this.isLocked(date, cell)
      cell.version = [
        ...(cell.base ? ['b1'] : []),
        ...cell.change_ids.map((id) => `c${id}.${versions.get(id)}`),
      ].join()
    }
    return cells.sort((a, b) => a.group_id - b.group_id || a.period_number - b.period_number)
  }

  board(week: string | null): BoardRead {
    const monday = week ?? mondayOf(this.today)
    if (weekday(monday) !== 1) throw new MockError(422, 'week는 해당 주 월요일이어야 합니다')
    const days = [0, 1, 2, 3, 4].map((i) => {
      const date = addDays(monday, i)
      return { date, day_off: this.isOff(date), cells: this.cells(date) }
    })
    const open = this.courses.filter((c) =>
      days.some((d) => d.cells.some((cell) => cell.group_id === c.id)),
    )
    return {
      teachers: sample.teachers.map(({ id, name }) => ({ id, name })),
      groups: [
        ...sample.groups.map(({ id, code, name, grade }) => ({
          id,
          code,
          name,
          type: 'class' as const,
          grade,
          parent_ids: [],
        })),
        ...open.map(({ id, name, grade }) => ({
          id,
          code: name,
          name,
          type: 'afterschool' as const,
          grade,
          parent_ids: [],
        })),
      ],
      rooms: sample.rooms,
      subjects: [...sample.subjects, ...this.courses.map(({ id, name }) => ({ id, name }))],
      days,
    }
  }

  freeTeachers(date: string, period: number | null) {
    const cells = this.cells(date).filter(hasLesson)
    const busy = (id: number, n?: number) =>
      cells.filter((c) => c.teacher_ids.includes(id) && (n === undefined || c.period_number === n))
        .length
    const away = (id: number, n: number) =>
      this.changes.some(
        (c) =>
          c.date === date &&
          c.scope === 'teacher' &&
          c.teacher_id === id &&
          ['cancel', 'substitute', 'event'].includes(c.type) &&
          (c.period_number === null || c.period_number === n),
      )
    return this.freePeriods(date, period, (n) => ({
      teachers: sample.teachers
        .filter((t) => !busy(t.id, n) && !away(t.id, n))
        .map((t) => ({ ...t, day_hours: busy(t.id) }))
        .sort((a, b) => a.day_hours - b.day_hours),
    }))
  }

  freeRooms(date: string, period: number | null) {
    const cells = this.cells(date).filter(hasLesson)
    return this.freePeriods(date, period, (n) => ({
      rooms: sample.rooms
        .filter((r) => r.is_special)
        .filter((r) => !cells.some((c) => c.period_number === n && c.room_id === r.id))
        .map(({ id, name }) => ({ id, name })),
    }))
  }

  private freePeriods<T>(date: string, period: number | null, read: (n: number) => T) {
    const day_off = this.isOff(date)
    const numbers = this.periodsOf(date).filter((n) => period === null || n === period)
    return {
      date,
      day_off,
      periods: day_off ? [] : numbers.map((n) => ({ period_number: n, ...read(n) })),
    }
  }

  // ---------- 충돌 검증 ----------
  issues(date: string): IssueRead[] {
    const cells = this.cells(date)
    const code = (id: number) =>
      sample.groups.find((g) => g.id === id)?.code ??
      this.courses.find((c) => c.id === id)?.name ??
      '?'
    const out: IssueRead[] = []
    const add = (kind: IssueCode, message: string, period: number | null, hit: BoardCell[]) => {
      const issue: IssueRead = {
        code: kind,
        severity: kind === 'no_effect' || kind === 'swap_unpaired' ? 'warning' : 'error',
        date,
        period_number: period,
        message,
        group_ids: hit.map((c) => c.group_id),
        teacher_id: null,
        room_id: null,
        change_ids: [...new Set(hit.flatMap((c) => c.change_ids))],
      }
      out.push(issue)
      return issue
    }
    for (const n of this.periodsOf(date)) {
      const lessons = cells.filter((c) => c.period_number === n && hasLesson(c))
      const names = (hit: BoardCell[]) => hit.map((c) => code(c.group_id)).join(', ')
      for (const t of sample.teachers) {
        const hit = lessons.filter((c) => c.teacher_ids.includes(t.id))
        if (clashes(hit))
          add(
            'teacher_double',
            `${t.name} 선생님 수업이 겹칩니다 (${names(hit)})`,
            n,
            hit,
          ).teacher_id = t.id
      }
      for (const r of sample.rooms) {
        const hit = lessons.filter((c) => c.room_id === r.id)
        if (clashes(hit))
          add('room_double', `${r.name} 교실이 겹칩니다 (${names(hit)})`, n, hit).room_id = r.id
      }
    }
    for (const c of cells)
      if (c.locked && c.change_ids.length)
        add(
          'slot_locked',
          `고정된 칸이라 바꿀 수 없습니다 (${code(c.group_id)})`,
          c.period_number,
          [c],
        )
    const applied = new Set(cells.flatMap((c) => c.change_ids))
    for (const c of this.changes.filter((x) => x.date === date && !applied.has(x.id))) {
      const issue = add(
        'no_effect',
        this.isOff(date)
          ? '공휴일·방학이거나 학기 중이 아니어서 변경이 적용되지 않습니다'
          : '변경이 적용되는 수업이 없습니다',
        c.period_number,
        [],
      )
      issue.group_ids = c.group_id === null ? [] : [c.group_id]
      issue.change_ids = [c.id]
    }
    return out
  }

  warnings(from: string, to: string) {
    const out: IssueRead[] = []
    for (let d = from; d <= to; d = addDays(d, 1)) out.push(...this.issues(d))
    return out
  }

  /** fn 을 실행하고 새로 생긴 문제만 돌려준다 */
  private newIssues(dates: string[], fn: () => void): IssueRead[] {
    const days = [...new Set(dates)].sort()
    const key = (i: IssueRead) =>
      same(i.code, 'no_effect') || i.code === 'slot_locked'
        ? JSON.stringify([i.code, i.date, i.period_number, i.group_ids, i.change_ids])
        : JSON.stringify([i.code, i.date, i.period_number, i.teacher_id, i.room_id, i.group_ids])
    const before = new Set(days.flatMap((d) => this.issues(d)).map(key))
    fn()
    return days.flatMap((d) => this.issues(d)).filter((i) => !before.has(key(i)))
  }

  private reject(issues: IssueRead[]) {
    const conflicts = issues.filter((i) => i.severity === 'error')
    if (!conflicts.length) return
    const more = conflicts.length > 1 ? ` 외 ${conflicts.length - 1}건` : ''
    throw new MockError(409, `시간표가 충돌합니다. ${conflicts[0]!.message}${more}`, conflicts)
  }

  // ---------- 변경 등록 ----------
  private add(items: ChangeCreate[]) {
    for (const c of items) {
      if (c.type === 'substitute' && !c.new_teacher_id)
        throw new MockError(422, '보강(substitute)이면 new_teacher_id가 필요합니다')
      if (c.type === 'room' && !c.room_id)
        throw new MockError(422, '교실변경(room)이면 room_id가 필요합니다')
    }
    this.begin()
    const changes: ChangeRead[] = []
    const issues = this.newIssues(
      items.map((i) => i.date),
      () => changes.push(...items.map((i) => this.insertChange(i))),
    )
    return { changes, issues }
  }

  create(items: ChangeCreate[]) {
    return this.transaction(() => {
      const { changes, issues } = this.add(items)
      this.reject(issues)
      return { changes, warnings: issues }
    })
  }

  validate(items: ChangeCreate[]) {
    const { issues } = this.transaction(() => this.add(items), true)
    const unsaved = issues.map((i) => ({ ...i, change_ids: [] }))
    const conflicts = unsaved.filter((i) => i.severity === 'error')
    return {
      ok: !conflicts.length,
      conflicts,
      warnings: unsaved.filter((i) => i.severity === 'warning'),
    }
  }

  swap({ source, target, memo }: CellSwap) {
    return this.create(this.swapChanges(source, target, memo))
  }

  private cell(r: CellRef) {
    return this.cells(r.date).find(
      (c) => c.period_number === r.period_number && c.group_id === r.group_id,
    )
  }

  private swapChanges(source: CellRef, target: CellRef, memo?: string | null): ChangeCreate[] {
    if (sameCell(source, target)) throw new MockError(422, '같은 칸으로는 옮길 수 없습니다')
    const a = this.cell(source)
    const b = this.cell(target)
    if (!hasLesson(a)) throw new MockError(422, '옮길 수업이 없습니다')
    if (this.isOff(target.date))
      throw new MockError(422, '공휴일·방학이거나 학기 중이 아닌 날로는 옮길 수 없습니다')
    if (blockOf(source.period_number) || blockOf(target.period_number))
      throw new MockError(422, '교체는 정규 1~7교시만 할 수 있습니다')
    if (!this.periodsOf(target.date).includes(target.period_number))
      throw new MockError(422, '그날 교시표에 없는 교시로는 옮길 수 없습니다')
    if (b?.status === 'event') throw new MockError(422, '행사가 있는 칸으로는 옮길 수 없습니다')
    const swap_pair_id = crypto.randomUUID()
    const common = { scope: 'group', swap_pair_id, memo } as const
    // 샘플 반은 홈교실 id 가 반 id 와 같다. 홈교실 수업은 옮긴 반의 홈교실을 쓴다
    const move = (c: BoardCell, to: CellRef): ChangeCreate => ({
      ...common,
      ...place(to),
      type: 'swap',
      subject_id: c.subject_id,
      new_teacher_id: c.teacher_ids[0],
      co_teacher_ids: c.teacher_ids.slice(1),
      room_id: c.room_id === c.group_id ? to.group_id : c.room_id,
    })
    return [
      hasLesson(b) ? move(b, source) : { ...common, ...place(source), type: 'cancel' },
      move(a, target),
    ]
  }

  /** 차례로 적용하고 마지막 결과만 검사한다 */
  swapBatch({ swaps, memo }: SwapBatch) {
    for (const ref of swaps.flatMap((s) => [s.source, s.target]))
      if (ref.version !== this.versioned(ref).version) throw new MockError(409, STALE)
    return this.transaction(() => {
      this.begin()
      const changes: ChangeRead[] = []
      const issues = this.newIssues(
        swaps.flatMap((s) => [s.source.date, s.target.date]),
        () => {
          for (const s of swaps)
            for (const c of this.swapChanges(s.source, s.target, memo))
              changes.push(this.insertChange(c))
        },
      )
      this.reject(issues)
      return { changes, warnings: issues }
    })
  }

  private versioned(ref: CellRef): VersionedCellRef {
    return { ...place(ref), version: this.cell(ref)?.version ?? EMPTY_CELL }
  }

  /** 저장해 보고 안 되면 그 이유. 상태는 그대로다 */
  private whyNot(swaps: SwapStep[]): MockError | null {
    try {
      this.transaction(() => this.swapBatch({ swaps }), true)
      return null
    } catch (e) {
      if (e instanceof MockError) return e
      throw e
    }
  }

  /** 연쇄 교체는 화면 확인용이라 같은 날 칸을 거치는 것만 찾는다 */
  swapCandidates(ref: CellRef, week = ref.date): SwapCandidates {
    if (!hasLesson(this.cell(ref))) throw new MockError(422, '옮길 수업이 없습니다')
    const source = this.versioned(ref)
    const monday = mondayOf(week)
    const refs = [0, 1, 2, 3, 4]
      .map((i) => addDays(monday, i))
      .filter((date) => !this.isOff(date))
      .flatMap((date) =>
        this.periodsOf(date)
          .filter((n) => !blockOf(n))
          .map((n) => this.versioned({ date, period_number: n, group_id: ref.group_id })),
      )
      .filter((r) => !sameCell(r, source))
    const targets: SwapTarget[] = []
    const chains: SwapCandidates['chains'] = []
    for (const target of refs) {
      const error = this.whyNot([{ source, target }])
      const swap = hasLesson(this.cell(target))
      targets.push({
        ...target,
        kind: swap ? 'swap' : 'move',
        ok: !error,
        reason: error && (error.conflicts?.[0]?.message ?? error.message),
      })
      if (!swap || !error?.conflicts) continue
      const steps = refs
        .filter((via) => via.date === target.date && !sameCell(via, target))
        .map((via) => [
          { source: target, target: via },
          { source, target },
        ])
        .find((x) => !this.whyNot(x))
      if (steps) chains.push({ steps })
    }
    return { source, targets, chains }
  }

  update(id: number, patch: Partial<ChangeCreate> & { version: number }) {
    const before = this.tables.change.get(id) as unknown as ChangeRead | undefined
    if (!before) throw new MockError(404, '변경 내역을 찾을 수 없습니다')
    if (before.version !== patch.version) throw new MockError(409, STALE)
    const after = { ...before, ...patch, version: before.version + 1 }
    return this.transaction(() => {
      this.begin()
      this.reject(
        this.newIssues([before.date, after.date], () => this.set('change', before, after)),
      )
      return after
    })
  }

  remove(entity: Entity, id: number) {
    const row = this.tables[entity].get(id)
    if (!row) throw new MockError(404, '이미 지워졌거나 없는 항목입니다')
    this.begin()
    const pair = entity === 'change' ? row.swap_pair_id : null
    const rows = pair
      ? [...this.tables.change.values()].filter((c) => c.swap_pair_id === pair)
      : [row]
    rows.forEach((r) => this.set(entity, r, null))
  }

  // ---------- 방과후 강좌 ----------
  /** 묶음 변경 = 두 교시의 변경 2건 */
  private pair({ block, ...rest }: BlockChangeCreate): ChangeCreate[] {
    const swap_pair_id = crypto.randomUUID()
    return AFTERSCHOOL_BLOCKS[block].map((period_number) => ({
      ...rest,
      period_number,
      scope: 'group',
      swap_pair_id,
    }))
  }
  createBlock(data: BlockChangeCreate) {
    return this.create(this.pair(data))
  }
  validateBlock(data: BlockChangeCreate) {
    return this.validate(this.pair(data))
  }

  private findCourse(id: number, revision: string) {
    const course = this.courses.find((c) => c.id === id)
    if (!course) throw new MockError(404, '방과후 강좌를 찾을 수 없습니다')
    if (course.revision !== revision) throw new MockError(409, STALE)
    return course
  }

  /** id 가 없으면 추가, 있으면 통째로 바꾼다 */
  saveCourse(id: number | null, data: CourseWrite | CourseUpdate): CourseRead {
    if (id !== null) this.findCourse(id, 'revision' in data ? data.revision : '')
    const others = this.courses.filter((c) => c.id !== id)
    if (others.some((c) => c.name === data.name))
      throw new MockError(409, '이미 쓰고 있는 이름입니다')
    const overlap = (a: SessionWrite, b: CourseRead['sessions'][number]) =>
      a.weekday === b.weekday &&
      a.block === b.block &&
      a.effective_from <= (b.effective_to ?? '9999') &&
      b.effective_from <= a.effective_to
    const base = this.periodSets[0]!.periods.map((p) => p.number)
    for (const s of data.sessions) {
      if (AFTERSCHOOL_BLOCKS[s.block].some((n) => !base.includes(n)))
        throw new MockError(422, `기본 교시표에 방과후${s.block} 시각을 먼저 등록하세요`)
      for (const c of others)
        for (const o of c.sessions.filter((x) => overlap(s, x))) {
          const teacher = o.teachers.find((t) => s.teacher_ids.includes(t.id))
          const what = teacher
            ? `${teacher.name} 선생님`
            : s.room_id !== null && s.room_id === o.room?.id && `${o.room.name} 교실`
          if (what)
            throw new MockError(
              409,
              `${'월화수목금'[s.weekday - 1]}요일 ${periodName(AFTERSCHOOL_BLOCKS[s.block][0])}에 ${what}이 '${c.name}'와 겹칩니다`,
            )
        }
    }
    const course: CourseRead = {
      id: id ?? Math.max(100, ...this.courses.map((c) => c.id)) + 1,
      term_id: data.term_id,
      name: data.name,
      grade: data.grade,
      revision: String(++this.seq),
      sessions: data.sessions.map(({ teacher_ids, room_id, ...s }) => ({
        ...s,
        teachers: sample.teachers.filter((t) => teacher_ids.includes(t.id)),
        room: sample.rooms.find((r) => r.id === room_id) ?? null,
      })),
    }
    this.courses = [...others, course].sort((a, b) => a.name.localeCompare(b.name, 'ko'))
    return course
  }

  removeCourse(id: number, revision: string) {
    this.findCourse(id, revision)
    this.courses = this.courses.filter((c) => c.id !== id)
    for (const c of this.changes) if (c.group_id === id) this.tables.change.delete(c.id)
  }

  addLock(data: LockCreate) {
    return this.write('slot_lock', null, {
      date: null,
      weekday: null,
      group_id: null,
      teacher_id: null,
      room_id: null,
      reason: null,
      ...data,
    })
  }

  addDay(
    entity: 'holiday' | 'day_schedule',
    data: Omit<HolidayRead, 'version'> | Omit<DayScheduleRead, 'version'>,
  ) {
    if (this.tables[entity].has(dateId(data.date)))
      throw new MockError(409, '이미 등록된 날짜입니다')
    return this.write(entity, null, { ...data, version: 1 })
  }

  /** 날짜는 키라서 바꾸지 않는다 */
  updateDay(
    entity: 'holiday' | 'day_schedule',
    date: string,
    { version, ...patch }: Partial<HolidayRead & DayScheduleRead>,
  ) {
    const before = this.tables[entity].get(dateId(date))
    if (!before) throw new MockError(404, '항목을 찾을 수 없습니다')
    if (before.version !== version) throw new MockError(409, STALE)
    const after = { ...before, ...patch, date, version: version! + 1 }
    this.begin()
    this.set(entity, before, after)
    return after
  }

  addPeriodSet(data: Pick<PeriodSetRead, 'term_id' | 'name' | 'periods'>) {
    if (this.periodSets.some((s) => s.term_id === data.term_id && s.name === data.name))
      throw new MockError(409, '이미 존재하는 값입니다')
    const set = { ...data, id: Math.max(0, ...this.periodSets.map((s) => s.id)) + 1, version: 1 }
    this.periodSets.push(set)
    return set
  }

  updatePeriodSet(id: number, { version, ...patch }: Partial<PeriodSetRead>) {
    const before = this.periodSets.find((s) => s.id === id)
    if (!before) throw new MockError(404, '항목을 찾을 수 없습니다')
    if (before.version !== version) throw new MockError(409, STALE)
    const after = { ...before, ...patch, id, version: version! + 1 }
    this.periodSets = this.periodSets.map((s) => (s === before ? after : s))
    return after
  }

  removeDay(entity: 'holiday' | 'day_schedule', date: string) {
    this.remove(entity, dateId(date))
  }

  // ---------- 이력·되돌리기 ----------
  /** 그 결과가 지금도 그대로인지. 뒤에 다시 수정됐으면 되돌릴 수 없다 */
  private isCurrent(logs: StoredLog[]) {
    return logs.every((l) => same(this.tables[l.entity].get(l.entity_id) ?? null, l.after))
  }

  /** 이력 한 줄을 되돌릴 때 같이 움직일 것들. 교체는 2건이 한 묶음이다 */
  private unit(log: StoredLog) {
    const pair = (l: StoredLog) => (l.after ?? l.before)?.swap_pair_id
    return this.logs.filter(
      (l) => l === log || (l.op === log.op && !!pair(log) && pair(l) === pair(log)),
    )
  }

  private invert(targets: StoredLog[]) {
    if (!this.isCurrent(targets))
      throw new MockError(409, '그 뒤에 다시 수정된 항목이라 되돌릴 수 없습니다')
    const logs = [...targets].reverse()
    const dates = logs.flatMap((l) =>
      [l.before?.date, l.after?.date].filter((d) => typeof d === 'string'),
    )
    this.reject(
      this.newIssues(dates, () => {
        for (const l of logs) this.set(l.entity, l.after as Row | null, l.before as Row | null)
      }),
    )
  }

  listLogs(filter: { from: string; to: string; entity: string; source: string }): LogRead[] {
    const day = (iso: string) =>
      new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
    return this.logs
      .filter(
        (l) =>
          (!filter.from || day(l.created_at) >= filter.from) &&
          (!filter.to || day(l.created_at) <= filter.to) &&
          (!filter.entity || l.entity === filter.entity) &&
          (!filter.source || l.source === filter.source),
      )
      .map((log) => ({ ...log, op: undefined, can_revert: this.isCurrent(this.unit(log)) }))
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id)
  }

  revert(logId: number) {
    const log = this.logs.find((l) => l.id === logId)
    if (!log) throw new MockError(404, '이력을 찾을 수 없습니다')
    this.transaction(() => {
      this.begin()
      this.invert(this.unit(log))
    })
  }

  revertBatch(id: number) {
    const batch = this.batches.find((b) => b.id === id)
    if (!batch) throw new MockError(404, '업로드 이력을 찾을 수 없습니다')
    if (batch.reverted_at) throw new MockError(409, '이미 되돌린 업로드입니다')
    batch.reverted_at = new Date().toISOString()
    this.rooms = this.rooms.filter((r) => r.batch !== id)
    this.onRevert.get(id)?.()
  }

  undo() {
    const op = this.ops.filter((o) => o.stack && !o.undone).at(-1)
    if (!op) throw new MockError(409, '실행 취소할 작업이 없습니다')
    this.step(op, true)
  }

  redo() {
    const op = this.ops.find((o) => o.stack && o.undone)
    if (!op) throw new MockError(409, '다시 실행할 작업이 없습니다')
    this.step(op, false)
  }

  /** 취소·다시 실행도 기록은 남기고, 스택에는 원래 작업만 둔다 */
  private step(op: Op, undone: boolean) {
    this.transaction(() => {
      this.begin(false)
      if (undone) this.invert(this.logs.filter((l) => l.op === op.id))
      else
        for (const l of this.logs.filter((x) => x.op === op.id))
          this.set(l.entity, l.before as Row | null, l.after as Row | null)
      op = this.ops.find((o) => o.id === op.id)!
      op.undone = undone
    })
  }
}

function matches(c: ChangeRead, cell: BoardCell) {
  if (c.period_number !== null && c.period_number !== cell.period_number) return false
  if (c.scope === 'all') return true
  if (c.scope === 'group') return c.group_id === cell.group_id
  // 학급 단위 변경까지 적용한 뒤의 담당 교사를 본다 (overlay.py)
  return cell.teacher_ids.includes(c.teacher_id!)
}

function apply(cell: BoardCell, c: ChangeRead) {
  cell.change_ids = [...cell.change_ids, c.id]
  cell.memo = c.memo ?? cell.memo
  if (c.type === 'cancel') cell.status = 'cancelled'
  else if (c.type === 'event') cell.status = 'event'
  else {
    cell.status = 'changed'
    cell.room_id = c.room_id ?? cell.room_id
    if (c.type === 'room') return
    cell.subject_id = c.subject_id ?? cell.subject_id
    if (c.new_teacher_id !== null)
      cell.teacher_ids =
        c.teacher_id !== null && cell.teacher_ids.includes(c.teacher_id)
          ? cell.teacher_ids.map((t) => (t === c.teacher_id ? c.new_teacher_id! : t))
          : [c.new_teacher_id, ...c.co_teacher_ids]
  }
}
