import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  addDays,
  fullDateLabel,
  shortDateLabel,
  currentWeekStart,
  monthWeekLabel,
  parseWeek,
  shiftWeek,
  weekLabel,
} from './weekly-date'

afterEach(() => {
  vi.useRealTimers()
})

describe('주간 시간표 날짜', () => {
  it('한국 시간 월요일 0시에 이번 주가 바뀐다', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-27T14:59:59Z'))
    expect(currentWeekStart()).toBe('2026-12-21')
    vi.setSystemTime(new Date('2026-12-27T15:00:00Z'))
    expect(currentWeekStart()).toBe('2026-12-28')
  })

  it('윤일과 일요일을 포함해 조회 날짜를 같은 주 월요일로 맞춘다', () => {
    expect(parseWeek('2024-02-29')).toBe('2024-02-26')
    expect(parseWeek('2024-03-03')).toBe('2024-02-26')
    expect(weekLabel('2024-02-26')).toBe('02.26 — 03.01')
  })

  it('해가 바뀌면 양쪽 연도를 표시하고 주 단위로 왕복한다', () => {
    expect(weekLabel('2026-12-28')).toBe('2026.12.28 — 2027.01.01')
    expect(shiftWeek('2026-12-28', 1)).toBe('2027-01-04')
    expect(shiftWeek('2027-01-04', -1)).toBe('2026-12-28')
  })

  it('하루 단위 날짜와 표시 이름을 만든다', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(fullDateLabel('2026-11-17')).toBe('11월 17일 화요일')
    expect(shortDateLabel('2026-11-18')).toBe('11.18 수')
  })

  it.each([null, '', '2026-02-29', '2026-1-5', '2026-13-01', '0000-01-01', '9999-12-31'])(
    '유효하지 않은 주를 거부한다 (%s)',
    (value) => expect(parseWeek(value)).toBeNull(),
  )
})

it('몇째 주인지 목요일이 있는 달로 센다', () => {
  expect(monthWeekLabel('2026-11-16')).toBe('11월 셋째 주')
  expect(monthWeekLabel('2026-12-28')).toBe('12월 다섯째 주')
  expect(monthWeekLabel('2026-06-29')).toBe('7월 첫째 주')
})
