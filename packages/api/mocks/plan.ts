import { http } from 'msw'
import type { BaseSlotRead, PlanSaved, PlanWrite } from '../src/plan'
import { mockBoard, route } from './admin-schedule'
import { addDays, MockError } from './admin-schedule-db'
import sample from './data/sample-timetable.json'

/** 새 학기 시간표 저장 목 (백엔드 app/services/term_plan.py). 겹침 검사는 하지 않고, 3단 보기에는 나오지 않는다. */
let slots: BaseSlotRead[] | undefined
let seq = 0

/** 샘플 주의 변경 전 수업을 기본 시간표로 쓴다 */
const load = () =>
  (slots ??= mockBoard(sample.sample_week).days.flatMap((day, i) =>
    day.cells.flatMap((c) =>
      c.base?.subject_id && c.period_number <= 7
        ? [
            {
              id: ++seq,
              version: 1,
              term_id: sample.term.id,
              weekday: i + 1,
              period_number: c.period_number,
              subject_id: c.base.subject_id,
              room_id: c.base.room_id,
              effective_from: sample.term.start_date,
              effective_to: null,
              group_ids: [c.group_id],
              teacher_ids: c.base.teacher_ids,
            },
          ]
        : [],
    ),
  ))

export const planHandlers = [
  http.get(
    '/api/base-slots',
    route(({ q }) => load().filter((s) => String(s.term_id) === q.get('term_id'))),
  ),
  http.post(
    '/api/base-slots/plan',
    route(async ({ body }): Promise<PlanSaved> => {
      const plan = (await body()) as PlanWrite
      const start = plan.effective_from
      const old = load().filter(
        (s) =>
          s.term_id === plan.term_id &&
          (s.effective_to === null || s.effective_to >= start) &&
          s.group_ids.some((g) => plan.group_ids.includes(g)),
      )
      const seen = new Map(plan.replaces.map((r) => [r.id, r.version]))
      if (old.length !== seen.size || old.some((s) => seen.get(s.id) !== s.version))
        throw new MockError(409, '그사이 기본 시간표가 바뀌었습니다. 다시 확인하고 저장하세요')
      const ended = old
        .filter((s) => s.effective_from < start)
        .map((s) => ({ ...s, effective_to: addDays(start, -1), version: s.version + 1 }))
      const created = plan.lessons.map((l) => ({
        ...l,
        id: ++seq,
        version: 1,
        term_id: plan.term_id,
        effective_from: start,
        effective_to: null,
      }))
      slots = [...load().filter((s) => !old.includes(s)), ...ended, ...created]
      return { batch_id: ++seq, created: created.length, replaced: old.length }
    }, 201),
  ),
]
