import { http, HttpResponse } from 'msw'
import { AFTERSCHOOL_PERIODS } from './afterschool-seed'
import { isMockTeacherLoggedIn } from './auth'
import sample from './data/sample-timetable.json'

/**
 * 시간표 목. 데이터는 백엔드 `scripts/seed_dev.py --export-mock` 으로 만든 가상 샘플이다
 * (다시 만든 뒤에는 `pnpm format`을 돌려야 CI 포맷 검사를 통과한다).
 *   - 2026-2학기 1학년 1~4반, 1~7교시. 교사 이름은 비로그인처럼 2번째 글자를 가림(허○진)
 *   - 샘플 주 2026-11-16~20 (오늘=화 11/17, 기준 1학년 2반 id=2)에 보강·교체·교실변경·휴강·행사가 있다
 *   - 응답 모양은 백엔드 TCB-9 `GET /timetable/{groups|teachers|rooms}/{id}` 와 같다
 *
 * `?week=` 를 다른 주로 주면 샘플 주를 그 주 날짜로 옮겨서 돌려준다 (변경도 같이 보인다).
 * `?week=` 도 `?date=` 도 없으면 샘플 주를 돌려준다 (실제 API는 이번 주).
 */

/** 백엔드 TCB-9 schemas/timetable.py 와 같은 모양 (openapi 재생성 전까지 쓰는 목 타입) */
export type NamedItem = { id: number; name: string }
export type Lesson = { subject: NamedItem | null; teachers: NamedItem[]; room: NamedItem | null }
export type TimetableCell = Lesson & {
  period_number: number
  group: NamedItem
  status: 'normal' | 'changed' | 'cancelled' | 'event'
  changed: boolean
  original: Lesson | null
}
export type TimetableDay = { date: string; cells: TimetableCell[]; holiday?: string | null }
export type TimetableRead = { start_date: string; end_date: string; days: TimetableDay[] }

type Target = 'groups' | 'teachers' | 'rooms'
const timetables = sample.timetables as Record<Target, Record<string, TimetableDay[]>>

const DAY_MS = 24 * 60 * 60 * 1000
const SAMPLE_WEEK = sample.sample_week

const HOLIDAYS: Record<string, string> = { '2026-12-25': '성탄절', '2027-01-01': '신정' }
/** 휴일이면 수업 없이 이름만 */
function onDate(day: TimetableDay, date: string): TimetableDay {
  const holiday = HOLIDAYS[date] ?? null
  return { date, holiday, cells: holiday ? [] : day.cells }
}

function toDate(s: string) {
  return new Date(`${s}T00:00:00Z`)
}
function toIso(d: Date) {
  return d.toISOString().slice(0, 10)
}
function addDays(s: string, n: number) {
  return toIso(new Date(toDate(s).getTime() + n * DAY_MS))
}
/** 0=월 ~ 6=일 */
function weekdayIndex(s: string) {
  return (toDate(s).getUTCDay() + 6) % 7
}

function timetable(target: Target, id: string, url: URL) {
  const days = timetables[target][id]
  if (!days)
    return HttpResponse.json({ detail: '시간표 조회 대상을 찾을 수 없습니다.' }, { status: 404 })

  const week = url.searchParams.get('week')
  const date = url.searchParams.get('date')
  if (week && date)
    return HttpResponse.json({ detail: 'week와 date는 함께 사용할 수 없습니다.' }, { status: 422 })
  if (week && weekdayIndex(week) !== 0)
    return HttpResponse.json({ detail: 'week는 해당 주 월요일이어야 합니다.' }, { status: 422 })

  if (date) {
    const day = days[weekdayIndex(date)]
    if (!day) return HttpResponse.json({ detail: 'date 형식이 잘못됐습니다.' }, { status: 422 })
    const body: TimetableRead = { start_date: date, end_date: date, days: [onDate(day, date)] }
    return HttpResponse.json(body)
  }
  const start = week ?? SAMPLE_WEEK
  const body: TimetableRead = {
    start_date: start,
    end_date: addDays(start, 6),
    days: days.map((day, i) => onDate(day, addDays(start, i))),
  }
  return HttpResponse.json(body)
}

/** 한 주를 날짜별로, 그룹 id마다 칸들 */
export function shiftedDays(week: string | null) {
  const groups = Object.entries(timetables.groups)
  return Array.from({ length: 7 }, (_, i) => ({
    date: addDays(week ?? SAMPLE_WEEK, i),
    groups: Object.fromEntries(groups.map(([id, days]) => [id, days[i]?.cells ?? []])) as Record<
      number,
      TimetableCell[]
    >,
  }))
}

export const timetableHandlers = [
  http.get('/api/groups', () => HttpResponse.json(sample.groups)),
  http.get('/api/teachers', () => HttpResponse.json(sample.teachers)),
  http.get('/api/rooms', () => HttpResponse.json(sample.rooms)),
  http.get('/api/subjects', () => HttpResponse.json(sample.subjects)),
  http.get('/api/periods', () => HttpResponse.json([...sample.periods, ...AFTERSCHOOL_PERIODS])),

  // 목 로그인 계정은 샘플 시간표의 첫 번째 선생님이고, 첫 번째 반의 담임이다.
  http.get('/api/timetable/me', async ({ request }) => {
    if (!isMockTeacherLoggedIn()) return new HttpResponse(null, { status: 401 })
    const response = timetable('teachers', String(sample.teachers[0]?.id), new URL(request.url))
    if (!response.ok) return response
    const [group] = sample.groups
    return HttpResponse.json({
      ...((await response.json()) as object),
      homeroom: group ? { id: group.id, name: group.name } : null,
    })
  }),
  http.get('/api/timetable/groups/:id', ({ params, request }) =>
    timetable('groups', String(params.id), new URL(request.url)),
  ),
  http.get('/api/timetable/teachers/:id', ({ params, request }) =>
    timetable('teachers', String(params.id), new URL(request.url)),
  ),
  http.get('/api/timetable/rooms/:id', ({ params, request }) =>
    timetable('rooms', String(params.id), new URL(request.url)),
  ),
]
