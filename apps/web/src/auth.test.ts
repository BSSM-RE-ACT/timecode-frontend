import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchMe } from './auth'
import { hasLoginHint, setLoginHint } from './login-hint'

const ME = { id: 1, email: 'teacher@bssm.hs.kr', name: '박서연', roles: ['teacher'] }

/** 주소마다 정해 둔 상태 코드로 답하는 서버. 여러 개면 차례로 쓴다. */
function server(statuses: Record<string, number[]>) {
  const calls: string[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    calls.push(url)
    const status = statuses[url]?.shift()
    return new Response(status === 200 ? JSON.stringify(ME) : null, { status })
  })
  return calls
}

beforeEach(() => {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('fetchMe', () => {
  it('access 토큰이 끝났으면 사용자 웹 주소로 갱신하고 로그인을 유지한다', async () => {
    const calls = server({ '/api/auth/me': [401, 200], '/api/auth/refresh': [200] })
    expect(await fetchMe()).toEqual(ME)
    expect(calls).toEqual(['/api/auth/me', '/api/auth/refresh', '/api/auth/me'])
    expect(hasLoginHint()).toBe(true)
  })

  it('로그인이 끝났으면 null이고, 다음부터 확인 요청을 보내지 않게 표시를 지운다', async () => {
    setLoginHint(true)
    server({ '/api/auth/me': [401], '/api/auth/refresh': [401] })
    expect(await fetchMe()).toBeNull()
    expect(hasLoginHint()).toBe(false)
  })

  it('서버 장애는 로그아웃으로 보지 않는다', async () => {
    setLoginHint(true)
    server({ '/api/auth/me': [503] })
    await expect(fetchMe()).rejects.toThrow()
    expect(hasLoginHint()).toBe(true)
  })
})

it('저장소를 막아 둔 브라우저에서도 오류가 나지 않는다', () => {
  vi.stubGlobal('localStorage', undefined)
  setLoginHint(true)
  expect(hasLoginHint()).toBe(false)
})
