import { http, HttpResponse } from 'msw'
import { AFTERSCHOOL_BLOCKS, type CourseRead } from '../src/afterschool'
import sample from './data/sample-timetable.json'
import { shiftedDays, type NamedItem, type TimetableCell } from './timetable'

/** 방과후 강좌 목. 강좌는 샘플 학기 내내 열린다 */

export const AFTERSCHOOL_PERIODS = [
  { number: 8, start_time: '16:40', end_time: '17:30' },
  { number: 9, start_time: '17:40', end_time: '18:30' },
  { number: 10, start_time: '19:20', end_time: '20:10' },
  { number: 11, start_time: '20:20', end_time: '21:10' },
]

const teacher = (index: number): NamedItem[] => {
  const found = sample.teachers[index]
  return found ? [{ id: found.id, name: found.name }] : []
}
const room = (index: number): NamedItem | null => {
  const found = sample.rooms.filter((r) => r.is_special)[index]
  return found ? { id: found.id, name: found.name } : null
}

/** [이름, 대상 학년, 교사, 특별실, [요일, 묶음][]] */
const SEED: [string, number | null, number, number, [number, 1 | 2][]][] = [
  ['로봇 제작', 1, 0, 0, [[1, 1], [3, 1]]], // prettier-ignore
  ['알고리즘 문제 풀이', null, 1, 1, [[1, 1]]],
  ['기타 합주', null, 2, 2, [[2, 1], [4, 2]]], // prettier-ignore
  ['영어 회화', 1, 3, 1, [[2, 1]]],
  ['정보처리기능사 실기', 2, 4, 0, [[2, 2], [4, 2]]], // prettier-ignore
]

export const seedCourses = (): CourseRead[] =>
  SEED.map(([name, grade, t, r, times], i) => ({
    id: 101 + i,
    term_id: sample.term.id,
    name,
    grade,
    revision: `${i}`,
    sessions: times.map(([weekday, block]) => ({
      weekday,
      block,
      effective_from: sample.term.start_date,
      effective_to: sample.term.end_date,
      teachers: teacher(t),
      room: room(r),
    })),
  }))

const courses = seedCourses()

/** 강좌의 그날 칸들. 기타 합주는 화요일에 교실이 바뀐 것으로 보인다 */
function courseCells(course: CourseRead, weekday: number): TimetableCell[] {
  return course.sessions
    .filter((s) => s.weekday === weekday)
    .flatMap((s) => {
      const lesson = { subject: { id: course.id, name: course.name }, teachers: s.teachers }
      const moved = course.name === '기타 합주' && weekday === 2
      return AFTERSCHOOL_BLOCKS[s.block].map((period_number) => ({
        ...lesson,
        room: moved ? room(3) : s.room,
        period_number,
        group: { id: course.id, name: course.name },
        status: moved ? ('changed' as const) : ('normal' as const),
        changed: moved,
        original: moved ? { ...lesson, room: s.room } : null,
      }))
    })
}

export const afterschoolHandlers = [
  http.get('/api/afterschool/courses', () => HttpResponse.json(courses)),

  // 내 반 + 고른 강좌
  http.get('/api/timetable/custom', ({ request }) => {
    const url = new URL(request.url)
    const ids = url.searchParams.getAll('groups').map(Number)
    const days = shiftedDays(url.searchParams.get('week')).map(({ date, groups }, i) => ({
      date,
      cells: ids.flatMap((id) => {
        const course = courses.find((c) => c.id === id)
        return course ? courseCells(course, i + 1) : (groups[id] ?? [])
      }),
    }))
    return HttpResponse.json({ start_date: days[0]?.date, end_date: days.at(-1)?.date, days })
  }),
]
