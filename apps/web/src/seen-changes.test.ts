import { expect, it } from 'vitest'
import { cellKey, joinChanges } from './cell-changes'
import { markWeekSeen, unreadChanges, type SeenChanges } from './seen-changes'

const diff = (date: string, change_ids: number[]) => ({
  date,
  period_number: 3,
  group_id: 2,
  change_ids,
  memo: null,
})
const seen: SeenChanges = { classCode: '1-2', since: '2026-11-16T00:00:00Z', weeks: {} }

it('칸에 걸린 변경 가운데 가장 늦은 시각을 쓰고, 목록에 없는 변경은 뺀다', () => {
  const cells = joinChanges(
    [diff('2026-11-17', [1, 2]), diff('2026-11-18', [9])],
    [
      { id: 1, updated_at: '2026-11-17T10:00:00+09:00' },
      { id: 2, updated_at: '2026-11-17T02:00:00Z' },
    ],
  )
  expect(cells).toEqual([
    {
      date: '2026-11-17',
      key: cellKey('2026-11-17', 3, 2),
      memo: null,
      updatedAt: '2026-11-17T02:00:00Z',
    },
  ])
})

it('이번 주를 확인해도 다음 주 변경은 확인하지 않은 채로 남는다', () => {
  const cell = (date: string) => ({
    date,
    key: date,
    memo: null,
    updatedAt: '2026-11-17T01:00:00Z',
  })
  const cells = [cell('2026-11-17'), cell('2026-11-24')]
  expect(unreadChanges(cells, seen)).toHaveLength(2)

  const marked = markWeekSeen(seen, '2026-11-16', [cell('2026-11-17')], '2026-11-16')
  expect(unreadChanges(cells, marked).map(({ date }) => date)).toEqual(['2026-11-24'])
})

it('확인한 뒤에 다시 바뀌면 또 알리고, 지난주 기록은 지운다', () => {
  const marked = markWeekSeen(
    { ...seen, weeks: { '2026-11-09': '2026-11-10T00:00:00Z' } },
    '2026-11-16',
    [{ date: '2026-11-17', key: 'x', memo: null, updatedAt: '2026-11-17T02:00:00Z' }],
    '2026-11-16',
  )
  expect(marked.weeks).toEqual({ '2026-11-16': '2026-11-17T02:00:00.000Z' })
  const again = { date: '2026-11-17', key: 'x', memo: null, updatedAt: '2026-11-17T03:00:00Z' }
  expect(unreadChanges([again], marked)).toHaveLength(1)
})
