import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { createSessionFetch, type Me } from '@timecode/api'
import { hasLoginHint, setLoginHint } from './login-hint'

/** 사용자 웹의 교직원 로그인. 학생은 로그인이 없고, 관리자 웹(/api/admin/auth)과 세션이 따로다. */
const AUTH = '/api/auth'
const USE_MOCK = import.meta.env.DEV && import.meta.env.VITE_USE_MOCK !== 'false'
const meQueryKey = ['me'] as const

export const sessionFetch = createSessionFetch(AUTH, 'timecode-refresh')

/** 로그인한 교직원. 로그인 안 했으면 null. */
export async function fetchMe(): Promise<Me | null> {
  const res = await sessionFetch(`${AUTH}/me`)
  if (res.status === 401 || res.status === 403) {
    setLoginHint(false)
    return null
  }
  if (!res.ok) throw new Error(`GET ${AUTH}/me ${res.status}`)
  setLoginHint(true)
  return res.json()
}

/** always: 로그인 화면처럼 표시가 없어도 확인해야 하는 곳 */
export function useMe({ always = false } = {}) {
  return useQuery({
    queryKey: meQueryKey,
    queryFn: fetchMe,
    enabled: always || hasLoginHint(),
    staleTime: 5 * 60_000,
    // access 토큰(15분)이 끝나면 이때 갱신된다
    refetchInterval: (query) => (query.state.data ? 5 * 60_000 : false),
  })
}

/**
 * 구글 로그인 시작. 끝나면 백엔드가 화면으로 돌려보낸다:
 * 성공 `/`, 첫 로그인 `/teacher/login?consent=1`, 실패 `/teacher/login?error=<코드>`
 */
export function useLogin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      setLoginHint(true)
      if (!USE_MOCK) {
        window.location.assign(`${AUTH}/google`)
        return
      }
      await fetch(`${AUTH}/mock-login`, { method: 'POST' })
      forgetTimetables(qc)
      await qc.invalidateQueries({ queryKey: meQueryKey })
    },
  })
}

/** 로그인 여부에 따라 교사 이름이 다르게 오므로, 로그인 정보 말고는 받아 둔 것을 모두 지운다 */
function forgetTimetables(qc: QueryClient) {
  qc.removeQueries({ predicate: (query) => query.queryKey[0] !== meQueryKey[0] })
}

/** 첫 로그인: 개인정보 수집·이용에 동의하면 로그인이 끝난다 */
export function useConsent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (): Promise<Me> => {
      const res = await fetch(`${AUTH}/consent`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accepted: true }),
      })
      if (!res.ok)
        throw new Error(
          res.status === 401
            ? '시간이 지나 로그인이 끝났어요. 처음부터 다시 로그인해 주세요.'
            : '동의를 저장하지 못했어요. 다시 시도해 주세요.',
        )
      return res.json()
    },
    onSuccess: (me) => {
      setLoginHint(true)
      forgetTimetables(qc)
      qc.setQueryData(meQueryKey, me)
    },
  })
}

export function useLogout() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const res = await fetch(`${AUTH}/logout`, { method: 'POST', credentials: 'include' })
      if (!res.ok) throw new Error('로그아웃하지 못했어요. 다시 시도해 주세요.')
    },
    onSuccess: () => {
      setLoginHint(false)
      forgetTimetables(qc)
      qc.setQueryData(meQueryKey, null)
    },
  })
}
