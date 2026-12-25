/**
 * 운영 탭 API 타입 (super_admin 전용, 명세 6장 `/admin/ops/*`).
 * 백엔드 `app/api/routes/ops.py` 응답에 맞춘다. metrics·errors·수동 백업·복구 테스트는 아직 없다(TCB-40).
 */

/** ISO 8601 시각 (시간대 포함) */
type DateTime = string

export type OpsStatus = 'ok' | 'error'

/** GET /admin/ops/health */
export type OpsHealth = {
  api: OpsStatus
  db: OpsStatus
  redis: OpsStatus
  /** 서버 주소가 https가 아니면(로컬) unconfigured */
  tunnel: OpsStatus | 'unconfigured'
}

/** GET /admin/ops/metrics?from=&to= (날짜, 한국 시간 기준) */
export type OpsMetrics = {
  requests: number
  errors: number
  rate_limited: number
  /** 아직 지나지 않은 시간은 넣지 않는다 */
  hourly: { hour: number; requests: number }[]
}

/** GET /admin/ops/errors?limit= */
export type OpsError = { id: number; created_at: DateTime; path: string; message: string }

export type AdminRole = 'admin' | 'super_admin'

/** GET /admin/ops/users — 교직원 명단 기준. 명단에 없는 루트 관리자도 포함한다. */
export type OpsUser = {
  email: string
  name: string
  /** 명단 구분. 명단에 없으면 null */
  kind: 'teacher' | 'staff' | null
  /** 한 번도 로그인하지 않았으면 null */
  user_id: number | null
  roles: string[]
  /** 서버 설정으로 정한 루트 관리자. 권한을 바꿀 수 없다 */
  root: boolean
  consented_at: DateTime | null
  last_login_at: DateTime | null
}

/**
 * PUT /admin/ops/users/{id}/roles
 * teacher/staff는 명단으로만 정해지므로 여기서는 관리 권한만 보낸다.
 */
export type OpsRolesUpdate = { roles: AdminRole[] }

/** GET /admin/ops/login-logs?user_id=&from= */
export type OpsLoginLog = {
  id: number
  user_name: string | null
  audience: 'app' | 'admin'
  ip: string | null
  user_agent: string | null
  success: boolean
  created_at: DateTime
}

/** GET /admin/ops/tokens */
export type OpsApiToken = {
  id: number
  user_name: string
  scope: string
  expires_at: DateTime
  revoked_at: DateTime | null
  last_used_at: DateTime | null
}

/** POST /admin/ops/tokens {user_id} — 토큰 원문은 이 응답에서만 볼 수 있다 */
export type OpsApiTokenCreated = { id: number; token: string; expires_at: DateTime }

export type OpsRunStatus = 'running' | 'success' | 'failed'

/** GET·POST /admin/ops/backups */
export type OpsBackup = {
  id: number
  kind: 'auto' | 'manual'
  size: number | null
  status: OpsRunStatus
  location: string | null
  created_at: DateTime
  /** 이 백업으로 한 마지막 복구 테스트 */
  restore_test: { status: OpsRunStatus; created_at: DateTime } | null
}

/** GET /admin/ops/push-logs?from= */
export type OpsPushLog = {
  id: number
  target: 'device' | 'user'
  group_name: string | null
  change_id: number | null
  sent: number
  failed: number
  created_at: DateTime
}

/** GET /admin/ops/subscriptions/summary — 한 기기가 여러 그룹을 구독할 수 있어 합계는 따로 준다 */
export type OpsSubscriptionSummary = {
  total: number
  groups: { group_id: number; group_name: string; devices: number }[]
}

/**
 * GET /admin/ops/audit?user_id=&entity=&source=&from=&to=&before_id=&limit=
 * 최신순. 더 보기는 마지막 id를 before_id로 보낸다.
 */
export type OpsAuditLog = {
  id: number
  entity: string
  entity_id: number
  action: string
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  user_name: string
  source: 'web' | 'mcp'
  created_at: DateTime
}

/** GET /maintenance (공개), PUT /admin/ops/maintenance */
export type OpsMaintenance = { enabled: boolean; message: string }
