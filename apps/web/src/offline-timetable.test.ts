import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { saveLastWeek, loadLastWeek, offlineTeacherLabel } from './offline-timetable'

let stored: string | null
const snapshot = {
  label: '1학년 2반',
  week: '2026-12-21',
  updatedAt: Date.now(),
  days: [{ date: '2026-12-22', lessons: [] }],
}

beforeEach(() => {
  stored = null
  vi.stubGlobal('localStorage', {
    setItem: (_key: string, value: string) => {
      stored = value
    },
    getItem: () => stored,
  })
})
afterEach(() => vi.unstubAllGlobals())

it('마지막으로 본 공개 시간표 하나만 유지한다', () => {
  expect(loadLastWeek()).toBeNull()
  saveLastWeek(snapshot)
  expect(loadLastWeek()).toEqual(snapshot)
  saveLastWeek({ ...snapshot, label: '실습실2' })
  expect(loadLastWeek()?.label).toBe('실습실2')
  expect(stored).not.toContain('1학년 2반')
})
it('교직원 실명을 남기지 않는다', () => {
  expect(offlineTeacherLabel('박서연')).toBe('박○연 선생님')
  expect(offlineTeacherLabel('김○준')).toBe('김○준 선생님')
  expect(offlineTeacherLabel('김정')).toBe('선생님')
})
it('깨진 데이터나 조회한 주와 일치하지 않는 날짜를 무시한다', () => {
  stored = '{'
  expect(loadLastWeek()).toBeNull()
  stored = JSON.stringify({ ...snapshot, week: '2026-12-28' })
  expect(loadLastWeek()).toBeNull()
  stored = JSON.stringify({ ...snapshot, days: [{ date: '2026-12-21', lessons: [{}] }] })
  expect(loadLastWeek()).toBeNull()
})
it('저장소가 차단돼도 온라인 사용이 가능하다', () => {
  vi.stubGlobal('localStorage', undefined)
  expect(() => saveLastWeek(snapshot)).not.toThrow()
  expect(loadLastWeek()).toBeNull()
})
