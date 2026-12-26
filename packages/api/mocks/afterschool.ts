import { http, HttpResponse } from 'msw'
import {
  AFTERSCHOOL_BLOCKS,
  type BlockChangeCreate,
  type CourseRead,
  type CourseUpdate,
  type CourseWrite,
} from '../src/afterschool'
import { mockDb, route } from './admin-schedule'
import { room } from './afterschool-seed'
import { shiftedDays, type TimetableCell } from './timetable'

/** 방과후 강좌 목. 강좌 상태는 관리자 목(admin-schedule-db.ts)과 같은 것을 쓴다 */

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
  http.get(
    '/api/afterschool/courses',
    route(() => mockDb().courses),
  ),
  http.post(
    '/api/afterschool/courses',
    route(async ({ body }) => mockDb().saveCourse(null, (await body()) as CourseWrite), 201),
  ),
  http.put(
    '/api/afterschool/courses/:id',
    route(async ({ id, body }) => mockDb().saveCourse(Number(id), (await body()) as CourseUpdate)),
  ),
  http.delete(
    '/api/afterschool/courses/:id',
    route(({ id, q }) => mockDb().removeCourse(Number(id), q.get('revision') ?? '')),
  ),
  http.post(
    '/api/afterschool/changes',
    route(async ({ body }) => mockDb().createBlock((await body()) as BlockChangeCreate), 201),
  ),
  http.post(
    '/api/afterschool/changes/validate',
    route(async ({ body }) => mockDb().validateBlock((await body()) as BlockChangeCreate)),
  ),

  // 내 반 + 고른 강좌
  http.get('/api/timetable/custom', ({ request }) => {
    const url = new URL(request.url)
    const ids = url.searchParams.getAll('groups').map(Number)
    const days = shiftedDays(url.searchParams.get('week')).map(({ date, groups }, i) => ({
      date,
      cells: ids.flatMap((id) => {
        const course = mockDb().courses.find((c) => c.id === id)
        return course ? courseCells(course, i + 1) : (groups[id] ?? [])
      }),
    }))
    return HttpResponse.json({ start_date: days[0]?.date, end_date: days.at(-1)?.date, days })
  }),
]
