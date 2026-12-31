import { AFTERSCHOOL_BLOCKS, BLOCK_NUMBERS, blockOf, periodName } from '@timecode/api'
import type { TimetableTarget } from './timetable-targets'

type LessonText = { subject: string; teacher: string; room: string }
export type GridLesson = LessonText & {
  period: number
  groupId: number
  group: string
  status: 'normal' | 'changed' | 'cancelled' | 'event'
  /** 바뀐 수업이면 무엇이 무엇으로 바뀌었는지. about은 바뀌지 않은 과목 이름 */
  change: { from: string; to: string; about: string } | null
  /** 바뀌기 전 수업. 바뀌지 않았거나 원래 없던 수업이면 null */
  original: LessonText | null
}
export type GridDay = {
  date: string
  lessons: GridLesson[]
  /** 공휴일·방학이면 그 이름 */
  holiday?: string
}

/** 표의 한 칸. 이어지는 같은 수업은 한 칸으로 묶는다 */
export type Block = { start: number; end: number; lessons: GridLesson[] }

export type Period = { number: number; start: string; end: string }

type Named = { name: string } | null
type ApiLesson = { subject: Named; teachers: { name: string }[]; room: Named }
type ApiCell = ApiLesson & {
  period_number: number
  group: { id: number; name: string }
  status: GridLesson['status']
  changed: boolean
  original: ApiLesson | null
}

const teacherNames = ({ teachers }: ApiLesson) => teachers.map(({ name }) => name).join(', ')

const lessonText = (lesson: ApiLesson): LessonText => ({
  subject: lesson.subject?.name ?? '',
  teacher: teacherNames(lesson),
  room: lesson.room?.name ?? '',
})

/** '1학년 2반' → '1-2' */
export function shortGroup(name: string) {
  return name.replace(/^(\d+)학년 (\d+)반$/, '$1-$2')
}

function readChange(cell: ApiCell): GridLesson['change'] {
  const { original, status } = cell
  const subject = cell.subject?.name ?? ''
  // 휴강·행사로 바뀌면 응답의 과목은 원래 과목 그대로다
  if (status === 'cancelled' || status === 'event')
    return {
      from: original?.subject?.name || subject,
      to: status === 'event' ? '행사' : '휴강',
      about: '',
    }
  if (!cell.changed) return null

  const to = subject || '과목 미등록'
  if (!original) return { from: '', to, about: '' }

  const before = original.subject?.name ?? ''
  if (before !== subject) return { from: before, to, about: '' }
  if (teacherNames(original) !== teacherNames(cell))
    return { from: teacherNames(original), to: teacherNames(cell) || '교사 미정', about: subject }
  if (original.room?.name !== cell.room?.name)
    return {
      from: original.room?.name ?? '',
      to: cell.room?.name ?? '교실 미정',
      about: subject,
    }
  return { from: '', to, about: '' }
}

/** 그날의 공휴일·방학 이름 */
export function readHoliday(day: object) {
  return 'holiday' in day && typeof day.holiday === 'string' && day.holiday
    ? day.holiday
    : undefined
}

/**
 * 표에 그릴 수업. 응답 형식은 readLessonDays가 먼저 확인한다.
 * 교사 이름이 들어 있으므로 기기에 저장하지 않는다.
 */
export function readGridDays(data: { days: { date: string; cells: ApiCell[] }[] }): GridDay[] {
  return data.days
    .map((day) => ({
      date: day.date,
      holiday: readHoliday(day),
      lessons: day.cells
        .map((cell) => ({
          period: cell.period_number,
          groupId: cell.group.id,
          group: shortGroup(cell.group.name),
          ...lessonText(cell),
          ...(cell.status === 'event' && { subject: '행사' }),
          status: cell.status,
          change: readChange(cell),
          original: cell.original && lessonText(cell.original),
        }))
        .sort((a, b) => a.period - b.period),
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** 월~금은 늘 보여 주고, 주말은 수업이 있을 때만 보여 준다 */
export function visibleDays(days: GridDay[]) {
  return days.filter(({ date, lessons }) => {
    const weekday = new Date(date).getUTCDay()
    return (weekday >= 1 && weekday <= 5) || lessons.length > 0
  })
}

/** 수업이 없는 주의 까닭. 휴일이 없으면 undefined */
export const holidayNames = (days: { holiday?: string }[]) =>
  [...new Set(days.flatMap(({ holiday }) => holiday ?? []))].join(', ') || undefined

const sameLesson = (a: GridLesson, b: GridLesson) =>
  JSON.stringify({ ...a, period: 0 }) === JSON.stringify({ ...b, period: 0 })

/** 이어지는 같은 수업을 한 칸으로 묶는다. 점심시간을 사이에 둔 수업은 묶지 않는다 */
export function toBlocks(lessons: GridLesson[], lunchAfter: number | null): Block[] {
  const blocks: Block[] = []
  for (const block of toPeriodSlots(lessons)) {
    const last = blocks.at(-1)
    const [lesson] = block.lessons
    const [previous] = last?.lessons ?? []
    if (
      last &&
      lesson &&
      previous &&
      last.lessons.length === 1 &&
      block.lessons.length === 1 &&
      last.end + 1 === block.start &&
      last.end !== lunchAfter &&
      sameLesson(previous, lesson)
    )
      last.end = block.end
    else blocks.push(block)
  }
  return [...blocks, ...toAfterschoolBlocks(lessons)]
}

/** 교시마다 한 칸. 방과후는 묶음마다 한 칸 */
export function toSlots(lessons: GridLesson[]): Block[] {
  return [...toPeriodSlots(lessons), ...toAfterschoolBlocks(lessons)]
}

/** 정규 교시는 수업이 없어도(공강) 빈 칸으로 채운다. 방과후는 있을 때만 */
export function daySlots(lessons: GridLesson[]): Block[] {
  const slots = toSlots(lessons)
  const free = Array.from({ length: 7 }, (_, index) => index + 1)
    .filter((period) => !slots.some(({ start }) => start === period))
    .map((period) => ({ start: period, end: period, lessons: [] }))
  return [...slots, ...free].sort((a, b) => a.start - b.start)
}

/** 같은 교시에 수업이 여럿이면(합반) 한 칸에 함께 넣는다 */
function toPeriodSlots(lessons: GridLesson[]): Block[] {
  const slots = new Map<number, Block>()
  for (const lesson of lessons) {
    if (blockOf(lesson.period)) continue
    const slot = slots.get(lesson.period)
    if (slot) slot.lessons.push(lesson)
    else slots.set(lesson.period, { start: lesson.period, end: lesson.period, lessons: [lesson] })
  }
  return [...slots.values()]
}

/** 방과후1(8·9교시), 방과후2(10·11교시)는 두 교시가 한 묶음이다 */
function toAfterschoolBlocks(lessons: GridLesson[]): Block[] {
  return BLOCK_NUMBERS.flatMap((block) => {
    const [start, end] = AFTERSCHOOL_BLOCKS[block]
    const held = lessons.filter(({ period }) => blockOf(period) === block)
    const unique = held.filter((a, i) => held.findIndex((b) => sameLesson(a, b)) === i)
    return unique.length ? [{ start, end, lessons: unique }] : []
  })
}

export function periodLabel({ start, end }: Block) {
  return start === end || blockOf(start) ? periodName(start) : `${start}–${end}교시`
}

export type ChangedBlock = Block & { date: string }

export function changedBlocks(days: GridDay[], lunchAfter: number | null): ChangedBlock[] {
  return days.flatMap(({ date, lessons }) =>
    toBlocks(lessons, lunchAfter)
      .filter((block) => block.lessons.some(({ change }) => change))
      .map((block) => ({ ...block, date })),
  )
}

export const isCancelled = ({ lessons }: Block) =>
  lessons.every(({ status }) => status === 'cancelled')

/** 실제로 하는 수업 시간 수. 휴강·행사는 빼고 합반은 한 시간으로 센다 */
export function countHours(days: GridDay[]) {
  return days.reduce(
    (sum, { lessons }) =>
      sum +
      new Set(
        lessons
          .filter(({ status }) => status !== 'cancelled' && status !== 'event')
          .map(({ period }) => period),
      ).size,
    0,
  )
}

export function weekSummary(
  target: TimetableTarget,
  days: GridDay[],
  /** 휴강까지 더한 수 */
  changed: number,
  isThisWeek: boolean,
  cancelled = 0,
) {
  const changedText = `${isThisWeek ? '이번 주 ' : ''}바뀐 수업 ${changed}건`
  if (target === 'groups') return changedText
  const hours = countHours(days)
  return target === 'rooms'
    ? `빈 칸 = 사용 가능 · 주 ${hours}시간 사용`
    : `주 ${hours}시간 · ${changedText}${cancelled ? ` (휴강 ${cancelled}건)` : ''}`
}

/** 바뀐 수업을 풀어 쓴 문장. 조사가 틀리지 않도록 이름 뒤에는 정해진 말만 붙인다 */
export function changeSentence({ change, original, status, subject, teacher, room }: GridLesson) {
  if (!change) return ''
  const before =
    original?.subject &&
    `원래는 ${original.subject}${original.teacher && `(${original.teacher})`} 시간이었어요.`
  const join = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' ')

  if (status === 'cancelled') return join('휴강이에요.', before)
  if (status === 'event') return join('행사로 바뀌었어요.', before)
  if (!original) return '원래 없던 수업이 새로 생겼어요.'
  if (original.subject !== subject)
    return join(
      teacher ? `${teacher} 선생님 수업으로 바뀌었어요.` : '다른 수업으로 바뀌었어요.',
      before,
    )
  if (original.teacher !== teacher)
    return join(
      teacher ? `${teacher} 선생님이 대신 수업해요.` : '선생님이 아직 정해지지 않았어요.',
      original.teacher && `원래는 ${original.teacher} 선생님 수업이었어요.`,
    )
  if (original.room !== room)
    return join(
      room ? `교실이 바뀌었어요. ${room}에서 수업해요.` : '교실이 아직 정해지지 않았어요.',
      original.room && `원래 교실: ${original.room}`,
    )
  return '수업 정보가 바뀌었어요.'
}

/** 여러 수업이 든 칸의 이름을 한 줄로 */
export const joinNames = (block: Block, key: 'subject' | 'teacher' | 'room' | 'group') =>
  [...new Set(block.lessons.map((lesson) => lesson[key]))].filter(Boolean).join(', ')

const TIME = /^\d{2}:\d{2}/

export function readPeriods(data: unknown): Period[] {
  if (!Array.isArray(data)) throw new Error('교시 시각의 형식이 올바르지 않아요.')
  return data.map((item: { number?: unknown; start_time?: unknown; end_time?: unknown } | null) => {
    if (
      typeof item?.number !== 'number' ||
      typeof item.start_time !== 'string' ||
      typeof item.end_time !== 'string' ||
      !TIME.test(item.start_time) ||
      !TIME.test(item.end_time)
    )
      throw new Error('교시 시각의 형식이 올바르지 않아요.')
    return {
      number: item.number,
      start: item.start_time.slice(0, 5),
      end: item.end_time.slice(0, 5),
    }
  })
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

/** 교시 사이가 30분 이상 비면 점심시간으로 본다 */
export function findLunch(periods: Period[]) {
  for (const [index, period] of periods.entries()) {
    const next = periods[index + 1]
    if (next && !blockOf(next.number) && minutes(next.start) - minutes(period.end) >= 30)
      return { after: period.number, start: period.end, end: next.start }
  }
  return null
}

export type Now = { date: string; time: string }

export function currentPeriod(periods: Period[], time: string) {
  return periods.find(({ start, end }) => start <= time && time < end)
}

/** 지금 수업과 다음 수업. 오늘 남은 수업이 없으면 null */
export function nowLessons(
  days: GridDay[],
  periods: Period[],
  lunchAfter: number | null,
  now: Now,
) {
  const today = days.find(({ date }) => date === now.date)
  if (!today) return null
  const blocks = toBlocks(
    today.lessons.filter(({ status }) => status !== 'cancelled'),
    lunchAfter,
  )
  const period = currentPeriod(periods, now.time)
  const current = period && blocks.find((b) => b.start <= period.number && period.number <= b.end)
  const next = blocks.find((block) => {
    const start = periods.find(({ number }) => number === block.start)?.start
    return start !== undefined && start > now.time
  })
  if (!current && !next) return null
  return { current: current && { block: current, period }, next }
}
