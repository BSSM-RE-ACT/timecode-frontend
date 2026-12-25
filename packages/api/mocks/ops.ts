import { http, HttpResponse } from 'msw'
import type {
  OpsApiToken,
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
} from '../src/ops'

/** 운영 탭 목. 사람·기록은 모두 가상이다. 새로고침하면 처음 상태로 돌아간다. */

const HOUR = 3_600_000
const DAY = 24 * HOUR
const ago = (ms: number) => new Date(Date.now() - ms).toISOString()
/** 한국 날짜 YYYY-MM-DD */
const kstDate = (iso: string) => new Date(Date.parse(iso) + 9 * HOUR).toISOString().slice(0, 10)
/** n일 전 한국 시간 03:00 (자동 백업 시각) */
const at3am = (daysAgo: number) =>
  new Date(`${kstDate(ago(daysAgo * DAY))}T03:00:00+09:00`).toISOString()

let maintenance: OpsMaintenance = { enabled: false, message: '' }

const users: OpsUser[] = [
  {
    email: 'teacher@bssm.hs.kr',
    name: '박서연',
    kind: 'teacher',
    user_id: 1,
    roles: ['teacher', 'admin', 'super_admin'],
    root: false,
    consented_at: ago(40 * DAY),
    last_login_at: ago(HOUR),
  },
  {
    email: 'teacher02@bssm.hs.kr',
    name: '김민수',
    kind: 'teacher',
    user_id: 2,
    roles: ['teacher', 'admin'],
    root: false,
    consented_at: ago(35 * DAY),
    last_login_at: ago(5 * HOUR),
  },
  {
    email: 'teacher03@bssm.hs.kr',
    name: '최은영',
    kind: 'teacher',
    user_id: 3,
    roles: ['teacher'],
    root: false,
    consented_at: ago(20 * DAY),
    last_login_at: ago(2 * DAY),
  },
  {
    email: 'staff01@bssm.hs.kr',
    name: '정하늘',
    kind: 'staff',
    user_id: 4,
    roles: ['staff'],
    root: false,
    consented_at: null,
    last_login_at: ago(3 * DAY),
  },
  {
    email: 'teacher04@bssm.hs.kr',
    name: '이준희',
    kind: 'teacher',
    user_id: null,
    roles: ['teacher'],
    root: false,
    consented_at: null,
    last_login_at: null,
  },
]

const loginLogs: (OpsLoginLog & { user_id: number | null })[] = [
  [1, true, 'admin', HOUR],
  [2, true, 'admin', 5 * HOUR],
  [null, false, 'admin', 6 * HOUR],
  [3, true, 'app', 2 * DAY],
  [4, true, 'app', 3 * DAY],
  [1, true, 'admin', 4 * DAY],
].map(([user_id, success, audience, t], i) => ({
  id: 100 - i,
  user_id: user_id as number | null,
  user_name: users.find((u) => u.user_id !== null && u.user_id === user_id)?.name ?? null,
  audience: audience as 'app' | 'admin',
  ip: `10.0.0.${10 + i}`,
  user_agent: i % 2 ? 'Chrome · Windows' : 'Safari · macOS',
  success: success as boolean,
  created_at: ago(t as number),
}))

let tokens: OpsApiToken[] = [
  {
    id: 3,
    user_name: '박서연',
    scope: 'import',
    expires_at: ago(-23 * DAY),
    revoked_at: null,
    last_used_at: ago(3 * HOUR),
  },
  {
    id: 2,
    user_name: '김민수',
    scope: 'import',
    expires_at: ago(-4 * DAY),
    revoked_at: ago(10 * DAY),
    last_used_at: ago(11 * DAY),
  },
  {
    id: 1,
    user_name: '박서연',
    scope: 'import',
    expires_at: ago(12 * DAY),
    revoked_at: null,
    last_used_at: null,
  },
]

let backups: OpsBackup[] = [0, 1, 2, 3, 4].map((d) => ({
  id: 50 - d,
  kind: 'auto',
  size: d === 3 ? null : 44_100_000 - d * 310_000,
  status: d === 3 ? 'failed' : 'success',
  location: d === 3 ? null : `backup/timecode-${kstDate(at3am(d))}.dump`,
  created_at: at3am(d),
  restore_test: d === 1 ? { status: 'success', created_at: ago(20 * HOUR) } : null,
}))

const errors: OpsError[] = [
  {
    id: 3,
    created_at: ago(2 * HOUR),
    path: '/api/timetable/groups/3',
    message: 'timeout 5s',
  },
  { id: 2, created_at: ago(9 * HOUR), path: '/api/auth/google', message: 'domain mismatch' },
  { id: 1, created_at: ago(28 * HOUR), path: '/api/admin/import/dry-run', message: 'row 34 parse' },
]

const pushLogs: OpsPushLog[] = [
  ['1학년 2반', 31, 24, 0, 2 * HOUR],
  ['2학년 1반', 30, 19, 2, 7 * HOUR],
  ['3학년 4반', 27, 0, 16, 2 * DAY],
  [null, 25, 3, 0, 3 * DAY],
].map(([group, change, sent, failed, t], i) => ({
  id: 40 - i,
  target: group ? 'device' : 'user',
  group_name: group as string | null,
  change_id: change as number,
  sent: sent as number,
  failed: failed as number,
  created_at: ago(t as number),
}))

const subscriptions: OpsSubscriptionSummary = {
  total: 143,
  groups: [1, 2, 3].flatMap((grade) =>
    [1, 2, 3, 4].map((n) => ({
      group_id: (grade - 1) * 4 + n,
      group_name: `${grade}학년 ${n}반`,
      devices: 18 - grade * 3 + ((n * 5) % 7),
    })),
  ),
}

const AUDIT_SAMPLES: Pick<OpsAuditLog, 'entity' | 'action' | 'before' | 'after'>[] = [
  {
    entity: 'change',
    action: 'update',
    before: { room_id: 4, memo: null, version: 1 },
    after: { room_id: 7, memo: '실습실 점검', version: 2 },
  },
  {
    entity: 'change',
    action: 'create',
    before: null,
    after: { date: '2026-12-22', period_number: 3, type: 'cancel' },
  },
  {
    entity: 'base_slot',
    action: 'update',
    before: { subject_id: 12, version: 3 },
    after: { subject_id: 15, version: 4 },
  },
  {
    entity: 'change',
    action: 'delete',
    before: { date: '2026-12-16', period_number: 5, type: 'room' },
    after: null,
  },
]
const auditLogs: (OpsAuditLog & { user_id: number })[] = Array.from({ length: 72 }, (_, i) => {
  const user_id = i % 3 === 0 ? 2 : 1
  return {
    ...AUDIT_SAMPLES[i % AUDIT_SAMPLES.length]!,
    id: 500 - i,
    entity_id: 120 - i,
    user_id,
    user_name: users.find((u) => u.user_id === user_id)!.name,
    source: i % 5 === 4 ? 'mcp' : 'web',
    created_at: ago(i * 5 * HOUR + HOUR / 2),
  }
})

const HOURLY = [
  450, 240, 240, 240, 450, 900, 2050, 4900, 6780, 4100, 3200, 2750, 4550, 3650, 2750, 2300, 2050,
  1850, 1400, 1150, 900, 700, 450, 450,
]

/** 점검 모드가 켜져 있으면 쓰기를 막는다 */
const blocked = () =>
  maintenance.enabled
    ? HttpResponse.json({ detail: '점검 중이라 저장할 수 없어요.' }, { status: 503 })
    : null
const notFound = () => HttpResponse.json({ detail: '찾을 수 없어요.' }, { status: 404 })

/** from·to(한국 날짜, 양 끝 포함)와 user_id로 거르기 */
function inQuery(url: URL, row: { created_at: string; user_id?: number | null }) {
  const [from, to, userId] = ['from', 'to', 'user_id'].map((k) => url.searchParams.get(k))
  const date = kstDate(row.created_at)
  return (
    (!from || date >= from) && (!to || date <= to) && (!userId || String(row.user_id) === userId)
  )
}

export const opsHandlers = [
  http.get('/api/admin/ops/health', () =>
    HttpResponse.json<OpsHealth>({ api: 'ok', db: 'ok', redis: 'ok', tunnel: 'ok' }),
  ),
  http.get('/api/admin/ops/metrics', () => {
    const nowHour = new Date(Date.now() + 9 * HOUR).getUTCHours()
    const hourly = HOURLY.slice(0, nowHour + 1).map((requests, hour) => ({ hour, requests }))
    return HttpResponse.json<OpsMetrics>({
      requests: hourly.reduce((sum, h) => sum + h.requests, 0),
      errors: 2,
      rate_limited: 37,
      hourly,
    })
  }),
  http.get('/api/admin/ops/errors', ({ request }) => {
    const limit = Number(new URL(request.url).searchParams.get('limit') ?? 20)
    return HttpResponse.json(errors.slice(0, limit))
  }),

  http.get('/api/admin/ops/users', () => HttpResponse.json(users)),
  http.put('/api/admin/ops/users/:id/roles', async ({ params, request }) => {
    const stop = blocked()
    if (stop) return stop
    const user = users.find((u) => u.user_id !== null && String(u.user_id) === params.id)
    if (!user) return notFound()
    const { roles } = (await request.json()) as OpsRolesUpdate
    user.roles = [...(user.kind ? [user.kind] : []), ...roles]
    return HttpResponse.json(user)
  }),
  http.get('/api/admin/ops/login-logs', ({ request }) => {
    const url = new URL(request.url)
    return HttpResponse.json(loginLogs.filter((l) => inQuery(url, l)))
  }),

  http.get('/api/admin/ops/tokens', () => HttpResponse.json(tokens)),
  http.post('/api/admin/ops/tokens', async ({ request }) => {
    const stop = blocked()
    if (stop) return stop
    const id = Math.max(...tokens.map((t) => t.id)) + 1
    const expires_at = ago(-30 * DAY)
    const { user_id } = (await request.json()) as { user_id: number }
    const owner = users.find((u) => u.user_id === user_id)
    if (!owner) return notFound()
    tokens = [
      {
        id,
        user_name: owner.name,
        scope: 'import',
        expires_at,
        revoked_at: null,
        last_used_at: null,
      },
      ...tokens,
    ]
    return HttpResponse.json(
      { id, token: `${id}.mock-token-not-real`, expires_at },
      { status: 201 },
    )
  }),
  http.delete('/api/admin/ops/tokens/:id', ({ params }) => {
    const stop = blocked()
    if (stop) return stop
    if (!tokens.some((t) => String(t.id) === params.id)) return notFound()
    tokens = tokens.map((t) => (String(t.id) === params.id ? { ...t, revoked_at: ago(0) } : t))
    return new HttpResponse(null, { status: 204 })
  }),

  http.get('/api/admin/ops/backups', () => HttpResponse.json(backups)),
  http.post('/api/admin/ops/backups', () => {
    const backup: OpsBackup = {
      id: Math.max(...backups.map((b) => b.id)) + 1,
      kind: 'manual',
      size: null,
      status: 'running',
      location: null,
      created_at: ago(0),
      restore_test: null,
    }
    backups = [backup, ...backups]
    setTimeout(() => {
      backups = backups.map((b) =>
        b.id === backup.id
          ? {
              ...b,
              status: 'success',
              size: 44_200_000,
              location: `backup/timecode-manual-${b.id}.dump`,
            }
          : b,
      )
    }, 3000)
    return HttpResponse.json(backup, { status: 202 })
  }),
  http.post('/api/admin/ops/backups/:id/restore-test', ({ params }) => {
    const backup = backups.find((b) => String(b.id) === params.id)
    if (!backup) return notFound()
    const created_at = ago(0)
    const setTest = (status: 'running' | 'success') => {
      backups = backups.map((b) =>
        b.id === backup.id ? { ...b, restore_test: { status, created_at } } : b,
      )
    }
    setTest('running')
    setTimeout(() => setTest('success'), 3000)
    return HttpResponse.json(
      backups.find((b) => b.id === backup.id),
      { status: 202 },
    )
  }),

  http.get('/api/admin/ops/push-logs', ({ request }) => {
    const url = new URL(request.url)
    return HttpResponse.json(pushLogs.filter((l) => inQuery(url, l)))
  }),
  http.get('/api/admin/ops/subscriptions/summary', () => HttpResponse.json(subscriptions)),

  http.get('/api/admin/ops/audit', ({ request }) => {
    const url = new URL(request.url)
    const q = url.searchParams
    const beforeId = Number(q.get('before_id') ?? Infinity)
    return HttpResponse.json(
      auditLogs
        .filter(
          (l) =>
            l.id < beforeId &&
            inQuery(url, l) &&
            (!q.get('entity') || l.entity === q.get('entity')) &&
            (!q.get('source') || l.source === q.get('source')),
        )
        .slice(0, Number(q.get('limit') ?? 50)),
    )
  }),

  http.get('/api/maintenance', () => HttpResponse.json(maintenance)),
  http.put('/api/admin/ops/maintenance', async ({ request }) => {
    maintenance = (await request.json()) as OpsMaintenance
    return HttpResponse.json(maintenance)
  }),
]
