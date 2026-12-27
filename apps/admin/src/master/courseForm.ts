import type { BlockNumber, CourseRead, CourseWrite } from '@timecode/api'

export const WEEKDAYS = ['월', '화', '수', '목', '금'] as const

export type SessionForm = {
  /** 화면에서 줄을 구분하는 값 */
  key: number
  weekday: number
  block: BlockNumber
  from: string
  to: string
  teacherIds: number[]
  roomId: number | null
}
export type CourseForm = { name: string; grade: number | null; sessions: SessionForm[] }
type Span = { start_date: string; end_date: string }

export const sessionName = (s: { weekday: number; block: BlockNumber }) =>
  `${WEEKDAYS[s.weekday - 1]} 방과후${s.block}`

export function toCourseForm(course: CourseRead | null, term: Span): CourseForm {
  if (!course)
    return {
      name: '',
      grade: null,
      sessions: [
        {
          key: 1,
          weekday: 1,
          block: 1,
          from: term.start_date,
          to: term.end_date,
          teacherIds: [],
          roomId: null,
        },
      ],
    }
  return {
    name: course.name,
    grade: course.grade,
    sessions: course.sessions.map((s, i) => ({
      key: i + 1,
      weekday: s.weekday,
      block: s.block,
      from: s.effective_from,
      to: s.effective_to ?? term.end_date,
      teacherIds: s.teachers.map((t) => t.id),
      roomId: s.room?.id ?? null,
    })),
  }
}

/** 마지막 시간을 베껴 다음 요일로 하나 더한다. 교사·교실·기간은 보통 같다 */
export function addSession(sessions: SessionForm[]): SessionForm[] {
  const last = sessions.at(-1)!
  return [
    ...sessions,
    { ...last, key: Math.max(...sessions.map((s) => s.key)) + 1, weekday: (last.weekday % 5) + 1 },
  ]
}

const overlaps = (a: SessionForm, b: SessionForm) => a.from <= b.to && b.from <= a.to

/** 문제가 없으면 null. 다른 강좌와 겹치는지는 서버가 본다 */
export function checkCourse(form: CourseForm, term: Span): string | null {
  const name = form.name.trim()
  if (!name) return '강좌명을 입력해 주세요.'
  if (name.length > 60) return '강좌명은 60자까지 쓸 수 있어요.'
  for (const [i, s] of form.sessions.entries()) {
    const label = sessionName(s)
    if (!s.from || !s.to) return `${label}의 기간을 입력해 주세요.`
    if (s.from > s.to) return `${label}의 종료일은 시작일보다 빠를 수 없어요.`
    if (s.from < term.start_date || s.to > term.end_date)
      return `${label}의 기간이 학기를 벗어나요. (${term.start_date} ~ ${term.end_date})`
    const twice = form.sessions
      .slice(0, i)
      .some((o) => o.weekday === s.weekday && o.block === s.block && overlaps(o, s))
    if (twice) return `${label}이 두 번 들어 있어요.`
  }
  return null
}

export const toCourseBody = (form: CourseForm, termId: number): CourseWrite => ({
  term_id: termId,
  name: form.name.trim(),
  grade: form.grade,
  sessions: form.sessions.map((s) => ({
    weekday: s.weekday,
    block: s.block,
    effective_from: s.from,
    effective_to: s.to,
    teacher_ids: s.teacherIds,
    room_id: s.roomId,
  })),
})

const unique = (values: string[]) => [...new Set(values.filter(Boolean))]

/** 목록 한 줄. 시간마다 다르면 모두 적는다 */
export function courseSummary(course: CourseRead) {
  const dot = (date: string) => date.slice(2).replaceAll('-', '.')
  return {
    times: unique(course.sessions.map(sessionName)).join(', '),
    teachers: unique(course.sessions.flatMap((s) => s.teachers.map((t) => t.name))).join(', '),
    rooms: unique(course.sessions.map((s) => s.room?.name ?? '')).join(', '),
    dates: unique(
      course.sessions.map(
        (s) => `${dot(s.effective_from)} ~ ${s.effective_to ? dot(s.effective_to) : ''}`,
      ),
    ).join(', '),
  }
}
