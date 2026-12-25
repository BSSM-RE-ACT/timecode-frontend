import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query'
import type {
  OpsApiToken,
  OpsApiTokenCreated,
  OpsAuditLog,
  OpsBackup,
  OpsError,
  OpsHealth,
  OpsLoginLog,
  OpsMaintenance,
  OpsMetrics,
  OpsPushLog,
  OpsRolesUpdate,
  OpsSubscriptionSummary,
  OpsUser,
} from '@timecode/api'
import { notReadyText, sessionFetch } from '../session'
import { todayKst } from './format'

type Params = Record<string, string | number | undefined>

async function request<T>(
  method: string,
  path: string,
  { params, body }: { params?: Params; body?: unknown } = {},
): Promise<T> {
  const search = new URLSearchParams()
  for (const [k, v] of Object.entries(params ?? {}))
    if (v !== undefined && v !== '') search.set(k, String(v))
  const query = search.size ? `?${search}` : ''
  const res = await sessionFetch(`/api${path}${query}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await errorMessage(res))
  return res.status === 204 ? (undefined as T) : res.json()
}

/** 서버가 준 문구가 있으면 그대로, 없으면 상태 코드에 맞는 문구 */
async function errorMessage(res: Response) {
  const body = await res.json().catch(() => null)
  if (typeof body?.detail === 'string')
    return notReadyText(res.status, body.detail) ?? (body.detail as string)
  if (res.status === 401) return '로그인이 끝났어요. 다시 로그인해 주세요.'
  if (res.status === 403) return '최고 관리자만 할 수 있어요.'
  return `요청을 처리하지 못했어요. (${res.status})`
}

const key = (...rest: unknown[]) => ['admin', 'ops', ...rest]

function useOps<T>(path: string, params?: Params) {
  return useQuery({
    queryKey: key(path, params),
    queryFn: () => request<T>('GET', `/admin/ops${path}`, { params }),
  })
}

/** 저장이 끝나면(실패해도) 관련 목록을 다시 불러온다 */
function useOpsMutation<TInput = void, TResult = unknown>(
  mutationFn: (input: TInput) => Promise<TResult>,
  invalidate: QueryKey,
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    onSettled: () => qc.invalidateQueries({ queryKey: invalidate }),
  })
}

// 서버 상태 — 1분마다 새로 불러온다
const LIVE = 60_000
export const useHealth = () =>
  useQuery({
    queryKey: key('/health'),
    queryFn: () => request<OpsHealth>('GET', '/admin/ops/health'),
    refetchInterval: LIVE,
  })
export const useTodayMetrics = () =>
  useQuery({
    queryKey: key('/metrics', 'today'),
    queryFn: () => {
      const today = todayKst()
      return request<OpsMetrics>('GET', '/admin/ops/metrics', {
        params: { from: today, to: today },
      })
    },
    refetchInterval: LIVE,
  })
export const useErrors = (limit: number) => useOps<OpsError[]>('/errors', { limit })

// 사용자·권한
export const useUsers = () => useOps<OpsUser[]>('/users')
export const useLoginLogs = (params: { user_id?: string; from?: string }) =>
  useOps<OpsLoginLog[]>('/login-logs', params)
export const useUpdateRoles = () =>
  useOpsMutation(
    ({ userId, ...body }: OpsRolesUpdate & { userId: number }) =>
      request<OpsUser>('PUT', `/admin/ops/users/${userId}/roles`, { body }),
    key('/users'),
  )

// API 토큰
export const useTokens = () => useOps<OpsApiToken[]>('/tokens')
export const useCreateToken = () =>
  useOpsMutation(
    (userId: number) =>
      request<OpsApiTokenCreated>('POST', '/admin/ops/tokens', { body: { user_id: userId } }),
    key('/tokens'),
  )
export const useRevokeToken = () =>
  useOpsMutation((id: number) => request('DELETE', `/admin/ops/tokens/${id}`), key('/tokens'))

// 백업 — 진행 중인 작업이 있으면 끝날 때까지 자주 확인한다
export const useBackups = () =>
  useQuery({
    queryKey: key('/backups'),
    queryFn: () => request<OpsBackup[]>('GET', '/admin/ops/backups'),
    refetchInterval: (q) =>
      q.state.data?.some((b) => b.status === 'running' || b.restore_test?.status === 'running')
        ? 2000
        : false,
  })
export const useRunBackup = () =>
  useOpsMutation(() => request<OpsBackup>('POST', '/admin/ops/backups'), key('/backups'))
export const useRestoreTest = () =>
  useOpsMutation(
    (id: number) => request<OpsBackup>('POST', `/admin/ops/backups/${id}/restore-test`),
    key('/backups'),
  )

// 알림
export const usePushLogs = (from: string) => useOps<OpsPushLog[]>('/push-logs', { from })
export const useSubscriptions = () => useOps<OpsSubscriptionSummary>('/subscriptions/summary')

// 감사 로그
export type AuditFilter = {
  user_id: string
  entity: string
  source: string
  from: string
  to: string
}
const AUDIT_PAGE = 50
export const useAuditLogs = (filter: AuditFilter) =>
  useInfiniteQuery({
    queryKey: key('/audit', filter),
    queryFn: ({ pageParam }) =>
      request<OpsAuditLog[]>('GET', '/admin/ops/audit', {
        params: { ...filter, before_id: pageParam, limit: AUDIT_PAGE },
      }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => (last.length === AUDIT_PAGE ? last.at(-1)!.id : undefined),
  })

// 점검 모드
export const useMaintenance = () =>
  useQuery({
    queryKey: key('/maintenance'),
    // 사용자 화면의 안내에도 쓰는 공개 주소
    queryFn: () => request<OpsMaintenance>('GET', '/maintenance'),
  })
export const useSetMaintenance = () =>
  useOpsMutation(
    (body: OpsMaintenance) => request<OpsMaintenance>('PUT', '/admin/ops/maintenance', { body }),
    key('/maintenance'),
  )
