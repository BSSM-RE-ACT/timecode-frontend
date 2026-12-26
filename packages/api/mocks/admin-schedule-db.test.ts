import { beforeEach, describe, expect, it } from 'vitest'
import { MockError, ScheduleDb } from './admin-schedule-db'

const MON = '2026-11-30' // 시드(이번 주 = 11/23~)가 없는 주
let db: ScheduleDb
beforeEach(() => {
  db = new ScheduleDb('2026-11-24')
})
const cell = (date: string, period: number, group: number) =>
  db.cells(date).find((c) => c.period_number === period && c.group_id === group)!
const ref = (date: string, period_number: number, group_id = 2) => ({
  date,
  period_number,
  group_id,
})

describe('관리자 목', () => {
  it('시드한 이번 주 변경에는 충돌이 없다', () => {
    expect(db.warnings('2026-11-23', '2026-11-27').filter((i) => i.severity === 'error')).toEqual(
      [],
    )
  })

  it('이미 수업 중인 교사로 보강하면 409, 저장되지 않는다', () => {
    const busy = cell(MON, 1, 1).teacher_ids[0]!
    const before = db.changes.length
    const item = {
      ...ref(MON, 1),
      scope: 'group',
      type: 'substitute',
      new_teacher_id: busy,
    } as const
    expect(db.validate([item]).ok).toBe(false)
    expect(() => db.create([item])).toThrow(MockError)
    expect(db.changes).toHaveLength(before)
  })

  it('교체 → 실행 취소 → 다시 실행', () => {
    const [a, b] = [cell(MON, 1, 2), cell(MON, 3, 2)]
    // 두 교사가 서로의 시간에 비어 있는 칸인지는 validate 로 먼저 거른다
    const done = (() => {
      for (let p = 2; p <= 6; p++)
        try {
          db.swap({ source: ref(MON, 1), target: ref(MON, p) })
          return p
        } catch (e) {
          if (!(e instanceof MockError)) throw e
        }
      return 0
    })()
    expect(done).toBeGreaterThan(0)
    expect(cell(MON, done, 2).subject_id).toBe(a.subject_id)
    db.undo()
    expect(cell(MON, 1, 2)).toEqual(a)
    expect(cell(MON, 3, 2)).toEqual(b)
    expect(() => db.undo()).toThrow('실행 취소할 작업이 없습니다')
    db.redo()
    expect(cell(MON, done, 2).subject_id).toBe(a.subject_id)
  })

  it('된다고 한 교체와 연쇄 교체는 모두 저장된다', () => {
    let chains = 0
    for (const period of [1, 2, 3]) {
      const found = db.swapCandidates(ref(MON, period))
      expect(found.targets.some((t) => t.ok)).toBe(true)
      const direct = found.targets
        .filter((t) => t.ok)
        .map(({ date, period_number, group_id, version }) => [
          { source: found.source, target: { date, period_number, group_id, version } },
        ])
      for (const swaps of [...direct, ...found.chains.map((c) => c.steps)]) {
        expect(db.swapBatch({ swaps }).changes).toHaveLength(swaps.length * 2)
        db.undo()
      }
      chains += found.chains.length
    }
    expect(chains).toBeGreaterThan(0)
    expect(db.changes.some((c) => c.date === MON)).toBe(false)
  })

  it('화면을 연 뒤 칸이 바뀌었으면 교체를 저장하지 않는다', () => {
    const { source, targets } = db.swapCandidates(ref(MON, 1))
    db.create([{ ...ref(MON, 1), scope: 'group', type: 'cancel' }])
    expect(() => db.swapBatch({ swaps: [{ source, target: targets[0]! }] })).toThrow('먼저 수정')
  })

  it('실행 취소를 두 번 하면 다시 실행은 먼저 한 일부터 돌아온다', () => {
    db.create([{ ...ref(MON, 1), scope: 'group', type: 'cancel' }])
    db.create([{ ...ref(MON, 2), scope: 'group', type: 'cancel' }])
    db.undo()
    db.undo()
    db.redo()
    expect(cell(MON, 1, 2).status).toBe('cancelled')
    expect(cell(MON, 2, 2).status).toBe('normal')
  })

  it('고정된 칸은 바꿀 수 없다', () => {
    db.addLock(ref(MON, 1))
    expect(cell(MON, 1, 2).locked).toBe(true)
    expect(() => db.create([{ ...ref(MON, 1), scope: 'group', type: 'cancel' }])).toThrow('고정')
  })

  it('이력 한 건을 되돌리면 다시 되돌릴 수 없다', () => {
    db.create([{ ...ref(MON, 1), scope: 'group', type: 'cancel' }])
    const log = db.listLogs({ from: '', to: '', entity: '', source: '' })[0]!
    expect(log.can_revert).toBe(true)
    db.revert(log.id)
    expect(cell(MON, 1, 2).status).toBe('normal')
    expect(() => db.revert(log.id)).toThrow('다시 수정된')
  })

  it('휴일이면 수업이 없고, 시험 교시표면 4교시까지만 있다', () => {
    db.addDay('holiday', { date: MON, name: '재량휴업' })
    expect(db.cells(MON)).toEqual([])
    db.addDay('day_schedule', { date: '2026-12-01', period_set_id: 3 })
    expect(Math.max(...db.cells('2026-12-01').map((c) => c.period_number))).toBe(4)
  })

  it('같은 과목·교사·교실이면 합반이라 겹침이 아니다', () => {
    const a = cell(MON, 1, 1)
    const same = {
      subject_id: a.subject_id,
      new_teacher_id: a.teacher_ids[0]!,
      room_id: a.room_id,
      scope: 'group',
      type: 'substitute',
    } as const
    expect(db.validate([{ ...ref(MON, 1), ...same }]).conflicts).toEqual([])
    const other = { ...ref(MON, 1), ...same, subject_id: a.subject_id! + 1 }
    expect(db.validate([other]).ok).toBe(false)
  })

  it('기준 데이터 화면에서 고친 휴일·교시표가 시간표에 반영되고, version이 다르면 409', () => {
    db.addDay('holiday', { date: MON, name: '재량휴업' })
    expect(db.updateDay('holiday', MON, { version: 1, name: '개교기념일' }).version).toBe(2)
    expect(() => db.updateDay('holiday', MON, { version: 1, name: 'x' })).toThrow('먼저 수정')
    const [set] = db.periodSets
    db.updatePeriodSet(1, { version: set!.version, periods: set!.periods.slice(0, 2) })
    expect(Math.max(...db.cells('2026-12-01').map((c) => c.period_number))).toBe(2)
  })
})
