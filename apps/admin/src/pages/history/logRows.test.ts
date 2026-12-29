import { describe, expect, it } from 'vitest'
import type { LogRead } from '@timecode/api'
import { historyRows } from './logRows'

const names = {
  teacher: (id?: number | null) => (id ? `교사${id}` : ''),
  group: (id?: number | null) => (id ? `1-${id}` : ''),
  room: (id?: number | null) => (id ? `교실${id}` : ''),
  subject: (id?: number | null) => (id ? `과목${id}` : ''),
}
let seq = 0
const log = (after: Record<string, unknown>, patch: Partial<LogRead> = {}): LogRead => {
  const id = ++seq
  return {
    id,
    entity: 'change',
    entity_id: id,
    action: 'create',
    before: null,
    after: { id, scope: 'group', group_id: 2, date: '2026-11-18', period_number: 3, ...after },
    user_id: 1,
    user_name: '박서연',
    source: 'web',
    created_at: '2026-11-17T07:20:00Z',
    can_revert: true,
    ...patch,
  }
}

describe('historyRows', () => {
  it('교체 2건은 한 줄, 하나라도 되돌릴 수 없으면 버튼이 없다', () => {
    const a = log({ type: 'swap', swap_pair_id: 'p' })
    const b = log({ type: 'swap', swap_pair_id: 'p', period_number: 5 })
    const rows = historyRows([b, a], [], names)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ target: '1-2', text: '11.18 수 3교시 ↔ 5교시 교체' })
    expect(historyRows([b, { ...a, can_revert: false }], [], names)[0]!.revert).toBeNull()
  })

  it('같은 교체를 등록했다 지우면 두 줄로 남는다', () => {
    const pair = { type: 'swap', swap_pair_id: 'p' }
    const [a, b] = [log(pair), log({ ...pair, period_number: 5 })]
    const removed = [a, b].map((l) =>
      log({}, { action: 'delete', entity_id: l.entity_id, before: l.after, after: null }),
    )
    const rows = historyRows([...removed.reverse(), b, a], [], names)
    expect(rows.map((r) => r.text)).toEqual([
      '11.18 수 3교시 ↔ 5교시 교체 삭제',
      '11.18 수 3교시 ↔ 5교시 교체',
    ])
  })

  it('방과후 변경은 두 교시를 한 건으로 적는다', () => {
    const pair = { type: 'cancel', swap_pair_id: 'p' }
    const [a, b] = [log({ ...pair, period_number: 8 }), log({ ...pair, period_number: 9 })]
    const rows = historyRows([b, a], [], names)
    expect(rows.map((r) => [r.text, r.tag.label])).toEqual([['11.18 수 방과후1 휴강', '휴강']])
  })

  it('보강·종일 휴강·칸 고정 해제 문구', () => {
    const texts = historyRows(
      [
        log({ type: 'substitute', new_teacher_id: 9 }),
        log({ type: 'cancel', period_number: null, memo: '출장', scope: 'teacher', teacher_id: 4 }),
        log(
          {},
          {
            entity: 'slot_lock',
            action: 'delete',
            before: { weekday: 1, date: null, period_number: 3, group_id: 2 },
            after: null,
          },
        ),
      ],
      [],
      names,
    ).map((r) => [r.target, r.text])
    expect(texts).toEqual([
      ['1-2', '11.18 수 3교시 보강 배정 (교사9)'],
      ['교사4', '11.18 수 종일 휴강 (출장)'],
      ['1-2', '매주 월 3교시 고정 해제'],
    ])
  })

  it('업로드는 시간순으로 끼워 넣고, 되돌린 업로드는 다시 되돌릴 수 없다', () => {
    const batch = {
      id: 12,
      user_name: '박서연',
      source: 'mcp' as const,
      row_counts: { 기본시간표: 1240 },
      committed_at: '2026-11-17T17:00:00+09:00', // 08:00Z
      reverted_at: null,
    }
    const rows = historyRows([log({ type: 'event' })], [batch], names)
    expect(rows[0]).toMatchObject({
      text: '기본시간표 1,240행 (업로드 #12)',
      revert: { type: 'batch', id: 12 },
    })
    const [plan] = historyRows([], [{ ...batch, row_counts: { '시간표 짜기': 372 } }], names)
    expect(plan).toMatchObject({ plan: true, text: '새 학기 시간표 372칸 저장' })
    const [moved] = historyRows([], [{ ...batch, row_counts: { '교실 변경': 12 } }], names)
    expect(moved).toMatchObject({ plan: true, text: '매주 교실 변경 12칸' })
    const done = historyRows([], [{ ...batch, reverted_at: '2026-11-18T00:00:00Z' }], names)
    expect(done[0]!.revert).toBeNull()
  })
})
