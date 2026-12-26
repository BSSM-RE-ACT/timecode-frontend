import { periodName, AFTERSCHOOL_BLOCKS, type CourseRead } from '@timecode/api'
import { WeeklyRequestError } from './timetable-targets'

/** 고른 강좌는 이 기기에만 저장한다. 서버로는 조회할 때 강좌 id만 보낸다 */
export type SavedCourses = { termId: number; ids: number[] }

const KEY = 'timecode.afterschool.v1'

export function loadCourses(): SavedCourses | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as SavedCourses | null
    if (!saved || !Number.isSafeInteger(saved.termId) || !Array.isArray(saved.ids)) return null
    const ids = saved.ids.filter((id) => Number.isSafeInteger(id) && id > 0)
    return ids.length ? { termId: saved.termId, ids } : null
  } catch {
    return null
  }
}

export function saveCourses(saved: SavedCourses | null) {
  try {
    if (saved?.ids.length) localStorage.setItem(KEY, JSON.stringify(saved))
    else localStorage.removeItem(KEY)
  } catch {
    // 브라우저 저장소를 사용할 수 없어도 현재 화면에서는 고른 강좌를 유지한다.
  }
}

function isCourse(value: unknown): value is CourseRead {
  const course = value as CourseRead | null
  return (
    Number.isSafeInteger(course?.id) &&
    Number.isSafeInteger(course?.term_id) &&
    typeof course?.name === 'string' &&
    Array.isArray(course.sessions)
  )
}

export async function fetchCourses(
  params: { week: string } | { term_id: string },
  signal: AbortSignal,
) {
  const response = await fetch(`/api/afterschool/courses?${new URLSearchParams(params)}`, {
    signal,
  })
  if (!response.ok) throw new WeeklyRequestError(response.status)
  const courses: unknown = await response.json()
  if (!Array.isArray(courses) || !courses.every(isCourse))
    throw new Error('방과후 강좌 목록의 형식이 올바르지 않아요.')
  return courses
}

/** 없어졌거나 이미 끝난 강좌를 뺀다. 학기가 바뀌면 지난 학기 강좌가 모두 빠진다 */
export function pruneCourses(saved: SavedCourses, termCourses: CourseRead[], today: string) {
  const open = new Set(
    termCourses
      .filter(({ sessions }) =>
        sessions.some(({ effective_to }) => effective_to === null || effective_to >= today),
      )
      .map(({ id }) => id),
  )
  const ids = saved.ids.filter((id) => open.has(id))
  if (ids.length === saved.ids.length) return saved
  return ids.length ? { ...saved, ids } : null
}

const overlaps = (a: CourseRead, b: CourseRead) =>
  a.sessions.some((x) =>
    b.sessions.some(
      (y) =>
        x.weekday === y.weekday &&
        x.block === y.block &&
        (y.effective_to === null || x.effective_from <= y.effective_to) &&
        (x.effective_to === null || y.effective_from <= x.effective_to),
    ),
  )

/** 고르거나 뺀다. 같은 요일·시간에는 하나만 들을 수 있어 겹치는 강좌는 빠진다 */
export function toggleCourse(ids: number[], course: CourseRead, courses: CourseRead[]) {
  if (ids.includes(course.id)) return { ids: ids.filter((id) => id !== course.id), dropped: [] }
  const dropped = courses.filter(({ id }) => ids.includes(id)).filter((c) => overlaps(c, course))
  return {
    ids: [...ids.filter((id) => !dropped.some((c) => c.id === id)), course.id],
    dropped: dropped.map(({ name }) => name),
  }
}

/** '월·수 방과후1' 처럼 같은 시간끼리 묶는다 */
export function sessionLabel({ sessions }: CourseRead) {
  const days = new Map<string, Set<number>>()
  for (const { weekday, block } of sessions) {
    const time = periodName(AFTERSCHOOL_BLOCKS[block][0])
    days.set(time, (days.get(time) ?? new Set()).add(weekday))
  }
  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([time, weekdays]) =>
        `${[...weekdays]
          .sort()
          .map((day) => '월화수목금'[day - 1])
          .join('·')} ${time}`,
    )
    .join(', ')
}
