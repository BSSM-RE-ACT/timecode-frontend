import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { sessionFetch } from './session'

/** 관리자 웹 전용 로그인. 사용자 웹(/api/auth)과 세션이 따로다. */
const AUTH = '/api/admin/auth'

/** GET /api/admin/auth/me 응답 */
export type Me = {
  id: number
  email: string
  name: string
  roles: string[]
}

const USE_MOCK = import.meta.env.DEV && import.meta.env.VITE_USE_MOCK !== 'false'

export const meQueryKey = ['me'] as const

/** 로그인 사용자. 로그인 안 했으면 null. */
export function useMe() {
  return useQuery({
    queryKey: meQueryKey,
    queryFn: async (): Promise<Me | null> => {
      const res = await sessionFetch(`${AUTH}/me`)
      if (res.status === 401) return null
      if (!res.ok) throw new Error(`GET ${AUTH}/me ${res.status}`)
      return res.json()
    },
    staleTime: 5 * 60_000,
  })
}

export const isAdmin = (me: Me) => me.roles.includes('admin') || me.roles.includes('super_admin')
export const isSuperAdmin = (me: Me) => me.roles.includes('super_admin')
export const roleLabel = (me: Me) => (isSuperAdmin(me) ? '최고 관리자' : '관리자')

/**
 * 구글 로그인 시작. 끝나면 백엔드가 화면으로 돌려보낸다:
 * 성공 `/`, 첫 로그인 `/login?consent=1`, 실패 `/login?error=<코드>`
 */
export function useLogin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      if (!USE_MOCK) {
        window.location.assign(`${AUTH}/google`)
        return
      }
      await fetch(`${AUTH}/mock-login`, { method: 'POST' })
      await qc.invalidateQueries({ queryKey: meQueryKey })
    },
  })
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
    onSuccess: (me) => qc.setQueryData(meQueryKey, me),
  })
}

export function useLogout() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      await fetch(`${AUTH}/logout`, { method: 'POST', credentials: 'include' })
    },
    onSettled: () => {
      qc.clear()
      qc.setQueryData(meQueryKey, null)
    },
  })
}
