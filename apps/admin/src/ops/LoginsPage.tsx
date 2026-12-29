import { useState } from 'react'
import type { OpsUser } from '@timecode/api'
import { useLoginLogs, useUsers } from './api'
import { formatDateTime, todayKst } from './format'
import { OpsPage } from './OpsPage'
import { FIELD, QueryView, Section, Table, Tag, TIME_CELL } from './parts'

export function LoginsPage() {
  const users = useUsers()
  return (
    <OpsPage>
      <LoginLogs users={users.data ?? []} />
    </OpsPage>
  )
}

function LoginLogs({ users }: { users: OpsUser[] }) {
  const [userId, setUserId] = useState('')
  const [from, setFrom] = useState(() => todayKst(7))
  const logs = useLoginLogs({ user_id: userId, from })

  return (
    <Section
      title="로그인 기록"
      aside={
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="사용자"
            className={FIELD}
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
          >
            <option value="">모든 사용자</option>
            <UserOptions users={users} />
          </select>
          <input
            type="date"
            aria-label="시작일"
            className={FIELD}
            value={from}
            max={todayKst()}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
      }
    >
      <QueryView query={logs}>
        {(data) => (
          <Table
            rows={data}
            rowKey={(l) => l.id}
            empty="이 기간의 로그인 기록이 없어요."
            minWidth="min-w-[720px]"
            columns={[
              { head: '시각', cell: (l) => formatDateTime(l.created_at), className: TIME_CELL },
              { head: '이름', cell: (l) => l.user_name ?? '알 수 없음' },
              { head: '화면', cell: (l) => (l.audience === 'admin' ? '관리자 웹' : '사용자 웹') },
              {
                head: '결과',
                cell: (l) => (l.success ? '성공' : <Tag tone="error">실패</Tag>),
              },
              { head: 'IP', cell: (l) => l.ip ?? '—', className: TIME_CELL },
              {
                head: '기기',
                cell: (l) => l.user_agent ?? '—',
                className: 'text-fg-secondary break-words',
              },
            ]}
          />
        )}
      </QueryView>
      <p className="text-xs leading-[1.5] text-fg-muted">로그인 기록은 90일 동안 보관해요.</p>
    </Section>
  )
}

/** 로그인한 적 있는 사용자만 기록이 있다 */
export function UserOptions({ users }: { users: OpsUser[] }) {
  return users
    .filter((u) => u.user_id !== null)
    .map((u) => (
      <option key={u.user_id} value={u.user_id!}>
        {u.name}
      </option>
    ))
}
