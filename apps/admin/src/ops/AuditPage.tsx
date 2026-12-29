import { useState } from 'react'
import type { OpsAuditLog } from '@timecode/api'
import { Button } from '@timecode/ui'
import { useAuditLogs, useUsers, type AuditFilter } from './api'
import { formatDateTime, todayKst } from './format'
import { OpsPage } from './OpsPage'
import { FIELD, QueryView, Table, TIME_CELL } from './parts'
import { UserOptions } from './LoginsPage'

/** ChangeLog.entity 이름. 목록에 없는 값은 그대로 보여 준다. */
const ENTITIES: Record<string, string> = {
  change: '변경',
  base_slot: '기본 시간표',
  slot_lock: '칸 고정',
  holiday: '휴일',
  day_schedule: '날짜별 교시표',
  terms: '학기',
  period_sets: '교시표',
  periods: '교시',
  rosters: '교직원 명단',
  teachers: '선생님',
  rooms: '교실',
  subjects: '과목',
  groups: '그룹',
  group_parents: '그룹 소속반',
  users: '권한',
  api_tokens: 'API 토큰',
  system_settings: '점검 모드',
  backup_runs: '백업',
  feedbacks: '피드백',
}
const ACTIONS: Record<string, string> = {
  create: '등록',
  update: '수정',
  delete: '삭제',
  roles: '변경',
  issue: '발급',
  revoke: '폐기',
  maintenance: '변경',
  request: '실행',
}

export function AuditPage() {
  const users = useUsers()
  const [filter, setFilter] = useState<AuditFilter>(() => ({
    user_id: '',
    entity: '',
    source: '',
    from: todayKst(30),
    to: todayKst(),
  }))
  const logs = useAuditLogs(filter)
  const bind = (name: keyof AuditFilter) => ({
    className: FIELD,
    value: filter[name],
    onChange: (e: { target: { value: string } }) =>
      setFilter((f) => ({ ...f, [name]: e.target.value })),
  })

  return (
    <OpsPage>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2" role="search">
          <input type="date" aria-label="시작일" max={filter.to || undefined} {...bind('from')} />
          <span className="text-fg-muted">–</span>
          <input type="date" aria-label="종료일" min={filter.from || undefined} {...bind('to')} />
          <select aria-label="사용자" {...bind('user_id')}>
            <option value="">모든 사용자</option>
            <UserOptions users={users.data ?? []} />
          </select>
          <select aria-label="대상" {...bind('entity')}>
            <option value="">모든 대상</option>
            {Object.entries(ENTITIES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select aria-label="출처" {...bind('source')}>
            <option value="">모든 출처</option>
            <option value="web">웹</option>
            <option value="mcp">MCP</option>
          </select>
        </div>

        <QueryView query={logs}>
          {({ pages }) => (
            <Table
              rows={pages.flat()}
              rowKey={(l) => l.id}
              empty="조건에 맞는 기록이 없어요."
              minWidth="min-w-[820px]"
              columns={[
                { head: '시각', cell: (l) => formatDateTime(l.created_at), className: TIME_CELL },
                { head: '사용자', cell: (l) => l.user_name, className: 'whitespace-nowrap' },
                {
                  head: '대상',
                  cell: (l) => `${ENTITIES[l.entity] ?? l.entity} #${l.entity_id}`,
                  className: 'whitespace-nowrap',
                },
                { head: '동작', cell: (l) => ACTIONS[l.action] ?? l.action },
                { head: '출처', cell: (l) => (l.source === 'mcp' ? 'MCP' : '웹') },
                { head: '내용', cell: (l) => <Diff log={l} />, className: 'w-1/2' },
              ]}
            />
          )}
        </QueryView>
        {logs.isFetchNextPageError && (
          <p role="alert" className="text-sm text-cancel-fg">
            더 불러오지 못했어요. 다시 시도해 주세요.
          </p>
        )}
        {logs.hasNextPage && (
          <Button
            variant="secondary"
            size="sm"
            className="self-center"
            disabled={logs.isFetchingNextPage}
            onClick={() => logs.fetchNextPage()}
          >
            {logs.isFetchingNextPage ? '불러오는 중…' : '더 보기'}
          </Button>
        )}
      </div>
    </OpsPage>
  )
}

const show = (v: unknown) =>
  v === null || v === undefined ? '없음' : typeof v === 'string' ? v : JSON.stringify(v)

/** 바뀐 필드만 보여 준다. 등록·삭제는 한쪽 값만 있다. */
function Diff({ log }: { log: OpsAuditLog }) {
  const { before, after } = log
  const fields = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])].filter(
    (k) => k !== 'version' && k !== 'updated_at' && show(before?.[k]) !== show(after?.[k]),
  )
  if (fields.length === 0) return <span className="text-fg-muted">—</span>
  const text = fields
    .map((k) =>
      before && after
        ? `${k}: ${show(before[k])} → ${show(after[k])}`
        : `${k}: ${show((after ?? before)?.[k])}`,
    )
    .join(', ')
  return (
    <details className="group text-[13px] text-fg-secondary">
      <summary
        title="누르면 전체 내용을 볼 수 있어요"
        className="line-clamp-1 cursor-pointer break-all group-open:line-clamp-none"
      >
        {text}
      </summary>
    </details>
  )
}
