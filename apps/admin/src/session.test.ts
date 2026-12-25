import { afterEach, describe, expect, it, vi } from 'vitest'
import { notReadyText, sessionFetch } from './session'

const REFRESH = '/api/admin/auth/refresh'

/** refresh 전에는 401, 성공한 뒤에는 200을 주는 서버 */
function server(refreshStatus: number) {
  let alive = false
  const calls: string[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    calls.push(url)
    if (url !== REFRESH) return new Response(null, { status: alive ? 200 : 401 })
    await Promise.resolve()
    alive = refreshStatus === 200
    return new Response(null, { status: refreshStatus })
  })
  return calls
}

afterEach(() => vi.unstubAllGlobals())

describe('sessionFetch', () => {
  it('401이면 한 번 갱신하고 다시 보낸다', async () => {
    const calls = server(200)
    expect((await sessionFetch('/api/a')).status).toBe(200)
    expect(calls).toEqual(['/api/a', REFRESH, '/api/a'])
  })

  it('동시에 401이 와도 갱신은 한 번만 한다', async () => {
    const calls = server(200)
    const all = await Promise.all(['/api/a', '/api/b', '/api/c'].map((url) => sessionFetch(url)))
    expect(all.map((r) => r.status)).toEqual([200, 200, 200])
    expect(calls.filter((url) => url === REFRESH)).toHaveLength(1)
  })

  it('갱신이 거절되면 401을 그대로 돌려준다', async () => {
    const calls = server(401)
    expect((await sessionFetch('/api/a')).status).toBe(401)
    expect(calls).toEqual(['/api/a', REFRESH])
  })

  it('서버 장애로 갱신하지 못하면 로그아웃으로 보지 않는다', async () => {
    server(503)
    expect((await sessionFetch('/api/a')).status).toBe(503)
  })
})

it('없는 주소와 없는 데이터를 구분한다', () => {
  expect(notReadyText(404, 'Not Found')).toBe('아직 준비 중인 기능이에요.')
  expect(notReadyText(405, 'Method Not Allowed')).toBe('아직 준비 중인 기능이에요.')
  expect(notReadyText(404, '토큰이 없습니다.')).toBeNull()
})
