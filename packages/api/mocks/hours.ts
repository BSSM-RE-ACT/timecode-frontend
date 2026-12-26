import { http, HttpResponse } from 'msw'
import type { BoardCell, BoardRead } from '../src/admin-schedule'
import { blockOf } from '../src/afterschool'
import type { HoursRead } from '../src/hours'
import { addDays } from './admin-schedule-db'
import { mockBoard } from './admin-schedule'

const hasLesson = (c: BoardCell) => c.status === 'normal' || c.status === 'changed'
const mondayOf = (date: string) =>
  addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7))

/**
 * GET /api/stats/hours (백엔드 services/stats.py) 목.
 * board에는 변경 종류가 없어서, 같은 과목인데 교사만 달라진 칸을 보강으로 센다. 합반은 1시간.
 */
export function hoursOf(board: BoardRead, from: string, to: string): HoursRead {
  const count = () => new Map<number, Set<string>>()
  const [base, actual, substituted, covered, cancelled, afterschool] = [
    count(),
    count(),
    count(),
    count(),
    count(),
    count(),
  ]
  for (const day of board.days) {
    if (day.date < from || day.date > to || day.day_off) continue
    for (const c of day.cells) {
      const add = (map: Map<number, Set<string>>, ids: number[]) =>
        ids.forEach((id) =>
          map.set(id, (map.get(id) ?? new Set()).add(`${day.date}|${c.period_number}`)),
        )
      if (blockOf(c.period_number)) {
        if (hasLesson(c)) add(afterschool, c.teacher_ids)
        continue
      }
      const old = c.base?.teacher_ids ?? []
      add(base, old)
      if (!hasLesson(c)) {
        add(cancelled, old)
        continue
      }
      add(actual, c.teacher_ids)
      if (c.base && c.base.subject_id === c.subject_id) {
        add(
          substituted,
          c.teacher_ids.filter((id) => !old.includes(id)),
        )
        add(
          covered,
          old.filter((id) => !c.teacher_ids.includes(id)),
        )
      }
    }
  }
  const size = (map: Map<number, Set<string>>, id: number) => map.get(id)?.size ?? 0
  return {
    date_from: from,
    date_to: to,
    teachers: board.teachers.map(({ id, name }) => ({
      teacher_id: id,
      name,
      base: size(base, id),
      actual: size(actual, id),
      substituted: size(substituted, id),
      covered: size(covered, id),
      cancelled: size(cancelled, id),
      afterschool: size(afterschool, id),
    })),
  }
}

/** 목은 한 주 안의 기간만 지원한다 (화면이 하루씩 부른다) */
export const hoursHandlers = [
  http.get('/api/stats/hours', ({ request }) => {
    const q = new URL(request.url).searchParams
    const from = q.get('date_from')
    const to = q.get('date_to')
    if (!from || !to || to < from || to > addDays(mondayOf(from), 6))
      return HttpResponse.json({ detail: '목은 한 주 안의 기간만 지원해요.' }, { status: 422 })
    return HttpResponse.json(hoursOf(mockBoard(mondayOf(from)), from, to))
  }),
]
