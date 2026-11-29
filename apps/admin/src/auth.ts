import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

/** GET /api/me 응답. OpenAPI(TCB-2)가 나오면 schema 타입으로 바꾼다. */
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
      const res = await fetch('/api/me', { credentials: 'include' })
      if (res.status === 401) return null
      if (!res.ok) throw new Error(`GET /api/me ${res.status}`)
      return res.json()
    },
    staleTime: 5 * 60_000,
  })
}

export const isAdmin = (me: Me) => me.roles.includes('admin') || me.roles.includes('super_admin')
export const isSuperAdmin = (me: Me) => me.roles.includes('super_admin')
export const roleLabel = (me: Me) => (isSuperAdmin(me) ? '최고 관리자' : '관리자')

/** 구글 로그인 시작. 관리자 웹은 audience=admin 으로 세션을 따로 쓴다. */
export function useLogin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      if (!USE_MOCK) {
        window.location.assign('/api/auth/google?audience=admin')
        return
      }
      await fetch('/api/auth/mock-login', { method: 'POST' })
      await qc.invalidateQueries({ queryKey: meQueryKey })
    },
  })
}

export function useLogout() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
    },
    onSettled: () => {
      qc.setQueryData(meQueryKey, null)
      qc.clear()
    },
  })
}
