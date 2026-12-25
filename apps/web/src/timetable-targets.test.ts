import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fetchClassGroups,
  fetchTargets,
  retryWeeklyRequest,
  WeeklyRequestError,
} from './timetable-targets'

afterEach(() => vi.unstubAllGlobals())

describe('조회 대상 목록', () => {
  it('실제 학급만 남기고 서버에서 받은 ID를 유지한다', async () => {
    const group = { id: 87, code: '1-2', grade: 1, name: '1학년 2반', type: 'class' }
    const request = vi.fn(async () => Response.json([{ ...group, id: 7, type: 'elective' }, group]))
    vi.stubGlobal('fetch', request)
    const { signal } = new AbortController()
    expect(await fetchClassGroups(signal)).toEqual([group])
    expect(request).toHaveBeenCalledWith('/api/groups', { signal })
  })

  it('선생님의 중복 과목을 정리하고 과목이 없는 선생님도 표시한다', async () => {
    vi.stubGlobal('fetch', async () =>
      Response.json([
        { id: 3, name: '김○준', subjects: ['국어', '국어'] },
        { id: 5, name: '이○연', subjects: [] },
      ]),
    )
    const options = await fetchTargets('teachers', new AbortController().signal)
    expect(options[0]).toMatchObject({ groups: ['국어'], subtitle: '국어' })
    expect(options[1]).toMatchObject({ groups: ['과목 미등록'] })
  })

  it('교실 목록에서 잘못된 ID를 거부한다', async () => {
    vi.stubGlobal('fetch', async () =>
      Response.json([{ id: -1, name: '실습실', is_special: true }]),
    )
    await expect(fetchTargets('rooms', new AbortController().signal)).rejects.toThrow()
  })

  it('요청 오류나 요청 제한은 자동 재시도하지 않고 서버 장애는 한 번 재시도한다', () => {
    expect(retryWeeklyRequest(0, new WeeklyRequestError(404))).toBe(false)
    expect(retryWeeklyRequest(0, new WeeklyRequestError(429))).toBe(false)
    expect(retryWeeklyRequest(0, new WeeklyRequestError(503))).toBe(true)
    expect(retryWeeklyRequest(1, new WeeklyRequestError(503))).toBe(false)
  })
})
