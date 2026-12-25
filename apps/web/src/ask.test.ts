import { expect, it } from 'vitest'
import type { AskLesson } from '@timecode/api'
import { byDate, dayLabel } from './ask'

it('dayLabel: 날짜 글자만 보고 요일을 붙인다', () => {
  expect(dayLabel('2026-12-28')).toBe('12/28(월)')
  expect(dayLabel('2027-01-03')).toBe('1/3(일)')
})

it('byDate: 받은 순서대로 날짜별로 묶는다', () => {
  const lesson = (date: string, period_number: number) => ({ date, period_number }) as AskLesson
  const [a, b, c] = [lesson('2026-12-28', 1), lesson('2026-12-28', 3), lesson('2026-12-29', 1)]
  expect(byDate([a, b, c])).toEqual([
    ['2026-12-28', [a, b]],
    ['2026-12-29', [c]],
  ])
})
