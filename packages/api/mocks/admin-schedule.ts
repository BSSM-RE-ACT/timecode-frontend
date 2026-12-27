import { http, HttpResponse } from 'msw'
import type {
  CellSwap,
  ChangeCreate,
  DayScheduleRead,
  HolidayRead,
  LockCreate,
  PeriodSetRead,
  SwapBatch,
} from '../src/admin-schedule'
import { isMockTeacherLoggedIn } from './auth'
import { addDays, mondayOf, MockError, ScheduleDb } from './admin-schedule-db'

/** 관리자 시간표 편집 목. 규칙과 상태는 admin-schedule-db.ts */

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
let current: ScheduleDb | undefined
const db = () => (current ??= new ScheduleDb(today()))
export const mockDb = db

/** 지금까지 등록한 변경이 반영된 한 주 데이터. 다른 목(시수 등)이 같은 상태를 쓸 때 */
export const mockBoard = (week: string | null = null) => db().board(week)

/** 그 교시에 비어 있는 교사들 */
export const mockFreeTeachers = (date: string, period: number) =>
  db().freeTeachers(date, period).periods[0]?.teachers ?? []

type Context = { request: Request; params: Record<string, string | readonly string[] | undefined> }

/** 결과를 JSON 으로, MockError 는 백엔드 에러 모양으로 바꾼다. 결과가 없으면 204 */
export function route(
  run: (c: { q: URLSearchParams; id: string; body: () => Promise<unknown> }) => unknown,
  status = 200,
) {
  return async ({ request, params }: Context) => {
    try {
      const data = await run({
        q: new URL(request.url).searchParams,
        id: String(params.id ?? ''),
        body: () => request.json(),
      })
      if (data === undefined) return new HttpResponse(null, { status: 204 })
      return HttpResponse.json(data as object, { status })
    } catch (e) {
      if (!(e instanceof MockError)) throw e
      return HttpResponse.json(
        { detail: e.message, ...(e.conflicts && { conflicts: e.conflicts }) },
        { status: e.status },
      )
    }
  }
}

const period = (q: URLSearchParams) =>
  q.get('period_number') ? Number(q.get('period_number')) : null

export const adminScheduleHandlers = [
  http.get(
    '/api/timetable/board',
    route(({ q }) => db().board(q.get('week'))),
  ),
  http.get(
    '/api/free/teachers',
    route(({ q }) => db().freeTeachers(q.get('date') ?? today(), period(q))),
  ),
  http.get(
    '/api/free/rooms',
    route(({ q }) => db().freeRooms(q.get('date') ?? today(), period(q))),
  ),
  http.get(
    '/api/warnings',
    route(({ q }) => {
      const from = q.get('date_from') ?? today()
      return db().warnings(from, q.get('date_to') ?? addDays(from, 6))
    }),
  ),

  // 변경
  http.get(
    '/api/changes',
    route(({ q }) =>
      db().changes.filter(
        (c) =>
          (!q.get('date_from') || c.date >= q.get('date_from')!) &&
          (!q.get('date_to') || c.date <= q.get('date_to')!) &&
          (!q.get('since') || Date.parse(c.updated_at) >= Date.parse(q.get('since')!)),
      ),
    ),
  ),
  // 기본 시간표와 달라진 칸 (백엔드 app/api/routes/compare.py). 메모는 로그인했을 때만 준다
  http.get(
    '/api/timetable/compare',
    route(({ q }) => {
      const from = q.get('date_from') ?? today()
      const to = q.get('date_to') ?? addDays(from, 6)
      const groupId = Number(q.get('group_id'))
      const teacherId = Number(q.get('teacher_id'))
      const diffs = []
      for (let week = mondayOf(from); week <= to; week = addDays(week, 7))
        for (const { date, cells } of db().board(week).days)
          for (const cell of date < from || date > to ? [] : cells) {
            const { subject_id, teacher_ids, room_id, base: before } = cell
            const hasLesson = cell.status === 'normal' || cell.status === 'changed'
            const after = hasLesson ? { subject_id, teacher_ids, room_id } : null
            const teachers = [...(before?.teacher_ids ?? []), ...(after?.teacher_ids ?? [])]
            if (
              !cell.change_ids.length ||
              (groupId && cell.group_id !== groupId) ||
              (teacherId && !teachers.includes(teacherId))
            )
              continue
            diffs.push({
              date,
              period_number: cell.period_number,
              group_id: cell.group_id,
              status: cell.status,
              before,
              after,
              change_ids: cell.change_ids,
              memo: isMockTeacherLoggedIn() ? cell.memo : null,
            })
          }
      return diffs
    }),
  ),
  http.post(
    '/api/changes',
    route(async ({ body }) => db().create([(await body()) as ChangeCreate]).changes[0], 201),
  ),
  http.post(
    '/api/changes/batch',
    route(
      async ({ body }) => db().create(((await body()) as { changes: ChangeCreate[] }).changes),
      201,
    ),
  ),
  http.post(
    '/api/changes/swap',
    route(async ({ body }) => db().swap((await body()) as CellSwap), 201),
  ),
  http.get(
    '/api/changes/swap-candidates',
    route(({ q }) =>
      db().swapCandidates(
        {
          date: q.get('date')!,
          period_number: Number(q.get('period_number')),
          group_id: Number(q.get('group_id')),
        },
        q.get('week') ?? undefined,
      ),
    ),
  ),
  http.post(
    '/api/changes/swap-batch',
    route(async ({ body }) => db().swapBatch((await body()) as SwapBatch), 201),
  ),
  http.post(
    '/api/changes/validate',
    route(async ({ body }) =>
      db().validate(((await body()) as { changes: ChangeCreate[] }).changes),
    ),
  ),
  http.patch(
    '/api/changes/:id',
    route(async ({ id, body }) =>
      db().update(Number(id), (await body()) as Partial<ChangeCreate> & { version: number }),
    ),
  ),
  http.delete(
    '/api/changes/:id',
    route(({ id }) => db().remove('change', Number(id))),
  ),

  // 이력·되돌리기·고정·휴일·교시표
  http.get(
    '/api/admin/logs',
    route(({ q }) => {
      const offset = Number(q.get('offset') ?? 0)
      return db()
        .listLogs({
          from: q.get('date_from') ?? '',
          to: q.get('date_to') ?? '',
          entity: q.get('entity') ?? '',
          source: q.get('source') ?? '',
        })
        .slice(offset, offset + Number(q.get('limit') ?? 50))
    }),
  ),
  http.post(
    '/api/admin/logs/:id/revert',
    route(({ id }) => db().revert(Number(id))),
  ),
  http.get(
    '/api/admin/import',
    route(() => db().batches),
  ),
  http.post(
    '/api/admin/import/:id/revert',
    route(({ id }) => db().revertBatch(Number(id))),
  ),
  http.post(
    '/api/admin/undo',
    route(() => db().undo()),
  ),
  http.post(
    '/api/admin/redo',
    route(() => db().redo()),
  ),
  http.get(
    '/api/admin/locks',
    route(() => db().locks),
  ),
  http.post(
    '/api/admin/locks',
    route(async ({ body }) => db().addLock((await body()) as LockCreate), 201),
  ),
  http.delete(
    '/api/admin/locks/:id',
    route(({ id }) => db().remove('slot_lock', Number(id))),
  ),
  http.get(
    '/api/admin/holidays',
    route(() => db().holidays),
  ),
  http.post(
    '/api/admin/holidays',
    route(async ({ body }) => db().addDay('holiday', (await body()) as HolidayRead), 201),
  ),
  http.patch(
    '/api/admin/holidays/:id',
    route(async ({ id, body }) =>
      db().updateDay('holiday', id, (await body()) as Partial<HolidayRead>),
    ),
  ),
  http.delete(
    '/api/admin/holidays/:id',
    route(({ id }) => db().removeDay('holiday', id)),
  ),
  http.get(
    '/api/admin/period-sets',
    route(() => db().periodSets),
  ),
  http.post(
    '/api/admin/period-sets',
    route(async ({ body }) => db().addPeriodSet((await body()) as PeriodSetRead), 201),
  ),
  http.patch(
    '/api/admin/period-sets/:id',
    route(async ({ id, body }) =>
      db().updatePeriodSet(Number(id), (await body()) as Partial<PeriodSetRead>),
    ),
  ),
  http.get(
    '/api/admin/day-schedules',
    route(() => db().daySchedules),
  ),
  http.post(
    '/api/admin/day-schedules',
    route(async ({ body }) => db().addDay('day_schedule', (await body()) as DayScheduleRead), 201),
  ),
  http.patch(
    '/api/admin/day-schedules/:id',
    route(async ({ id, body }) =>
      db().updateDay('day_schedule', id, (await body()) as Partial<DayScheduleRead>),
    ),
  ),
  http.delete(
    '/api/admin/day-schedules/:id',
    route(({ id }) => db().removeDay('day_schedule', id)),
  ),
]
