import { beforeEach, expect, it } from 'vitest'
import type { CourseWrite } from '../src/afterschool'
import { ScheduleDb } from './admin-schedule-db'
import { hoursOf } from './hours'

const MON = '2026-11-30' // 시드(이번 주 = 11/23~)가 없는 주
const ROBOT = 101
let db: ScheduleDb
beforeEach(() => {
  db = new ScheduleDb('2026-11-24')
})
const course = () => db.courses.find((c) => c.id === ROBOT)!
const cells = (date = MON) => db.cells(date).filter((c) => c.group_id === ROBOT)
const write = (patch: Partial<CourseWrite> = {}): CourseWrite => ({
  term_id: 1,
  name: '새 강좌',
  grade: null,
  sessions: [
    {
      weekday: 5,
      block: 1,
      effective_from: '2026-11-30',
      effective_to: '2026-12-31',
      teacher_ids: [1],
      room_id: null,
    },
  ],
  ...patch,
})

it('강좌는 8·9교시 두 칸으로 나오고 그 주에 열리는 것만 그룹에 있다', () => {
  expect(cells().map((c) => c.period_number)).toEqual([8, 9])
  const open = db.board(MON).groups.filter((g) => g.type === 'afterschool')
  expect(open.map((g) => g.id)).toContain(ROBOT)
  db.saveCourse(null, write())
  expect(db.board(MON).groups.some((g) => g.name === '새 강좌')).toBe(true)
  expect(db.board('2026-11-23').groups.some((g) => g.name === '새 강좌')).toBe(false)
})

it('묶음 변경은 두 교시에 같이 걸리고 한 번에 취소된다', () => {
  db.createBlock({ date: MON, block: 1, group_id: ROBOT, type: 'cancel' })
  expect(cells().map((c) => c.status)).toEqual(['cancelled', 'cancelled'])
  db.undo()
  expect(cells().map((c) => c.status)).toEqual(['normal', 'normal'])
})

it('같은 시간 다른 강좌의 교사로 보강하면 막힌다', () => {
  const busy = db.courses.find((c) => c.name === '알고리즘 문제 풀이')!.sessions[0]!.teachers[0]!
  const { ok, conflicts } = db.validateBlock({
    date: MON,
    block: 1,
    group_id: ROBOT,
    type: 'substitute',
    new_teacher_id: busy.id,
  })
  expect(ok).toBe(false)
  expect(conflicts.map((c) => c.period_number)).toEqual([8, 9])
})

it('강좌 저장: 겹치는 교사·이름, 오래된 revision 은 409', () => {
  const clash = write()
  clash.sessions[0] = {
    ...clash.sessions[0]!,
    weekday: 1,
    teacher_ids: [course().sessions[0]!.teachers[0]!.id],
  }
  expect(() => db.saveCourse(null, clash)).toThrow('겹칩니다')
  expect(() => db.saveCourse(null, write({ name: '로봇 제작' }))).toThrow('이미 쓰고 있는')
  const old = course().revision
  db.saveCourse(ROBOT, { ...write({ name: '로봇 심화' }), revision: old })
  expect(() => db.removeCourse(ROBOT, old)).toThrow('먼저 수정')
})

it('시수는 정규와 방과후를 따로 센다', () => {
  const id = course().sessions[0]!.teachers[0]!.id
  const row = hoursOf(db.board(MON), MON, MON).teachers.find((t) => t.teacher_id === id)!
  expect(row.afterschool).toBe(2)
  expect(row.actual).toBe(db.cells(MON).filter((c) => c.period_number < 8 && c.teacher_ids.includes(id)).length) // prettier-ignore
})
