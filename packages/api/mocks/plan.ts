import { http } from 'msw'
import type { BaseSlotRead, PlanSaved, PlanWrite, RoomsSaved, RoomsWrite } from '../src/plan'
import { mockBoard, mockDb, route } from './admin-schedule'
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
    route(({ q }) => {
      const is = (key: string, values: number[]) =>
        !q.get(key) || values.includes(Number(q.get(key)))
      return load().filter(
        (s) =>
          is('term_id', [s.term_id]) && is('weekday', [s.weekday]) && is('group_id', s.group_ids),
      )
    }),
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
  // 교실만 매주 바꾸기 (백엔드 app/services/base_rooms.py). 겹침 검사는 바꾸는 주만 한다
  http.post(
    '/api/base-slots/rooms',
    route(async ({ body }): Promise<RoomsSaved> => {
      const { effective_from: from, slots: wanted } = (await body()) as RoomsWrite
      const db = mockDb()
      const before = load()
      const batch = ++seq + 10_000
      const picked = wanted.map((w) => {
        const old = before.find((s) => s.id === w.id && s.version === w.version)
        if (!old)
          throw new MockError(409, '그사이 기본 시간표가 바뀌었습니다. 다시 확인하고 저장하세요')
        return { old, room_id: w.room_id }
      })
      const saved = db.rooms
      db.rooms = [
        ...saved,
        ...picked.flatMap(({ old, room_id }) =>
          old.group_ids.map((group) => ({
            batch,
            from,
            weekday: old.weekday,
            period: old.period_number,
            group,
            // 샘플은 학급 번호가 곧 홈교실 번호다
            room_id: room_id ?? group,
          })),
        ),
      ]
      const clash = db.warnings(from, addDays(from, 6)).find((i) => i.code === 'room_double')
      if (clash) {
        db.rooms = saved
        throw new MockError(409, `시간표가 충돌합니다. ${clash.message}`)
      }
      slots = before.flatMap((s) => {
        const hit = picked.find((p) => p.old === s)
        if (!hit) return [s]
        if (s.effective_from >= from)
          return [{ ...s, room_id: hit.room_id, version: s.version + 1 }]
        return [
          { ...s, effective_to: addDays(from, -1), version: s.version + 1 },
          { ...s, id: ++seq, version: 1, room_id: hit.room_id, effective_from: from },
        ]
      })
      db.onRevert.set(batch, () => (slots = before))
      db.batches.push({
        id: batch,
        user_name: '박서연',
        source: 'web',
        row_counts: { '교실 변경': picked.length },
        committed_at: new Date().toISOString(),
        reverted_at: null,
      })
      return { batch_id: batch, changed: picked.length }
    }, 201),
  ),
]
