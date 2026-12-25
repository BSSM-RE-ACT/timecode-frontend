import { useState } from 'react'
import { useNavigate } from 'react-router'
import type { AdminRole, OpsUser } from '@timecode/api'
import { Button } from '@timecode/ui'
import { useMe } from '../auth'
import { useLoginLogs, useUpdateRoles, useUsers } from './api'
import { formatDateTime, todayKst } from './format'
import { OpsPage } from './OpsPage'
import { ConfirmModal, FIELD, QueryView, RowButton, Section, Table, Tag, TIME_CELL } from './parts'
import { useToast } from './useToast'

type Level = 'none' | AdminRole

const LEVELS: { value: Level; label: string; hint: string }[] = [
  { value: 'none', label: '권한 없음', hint: '조회만 할 수 있어요.' },
  { value: 'admin', label: '관리자', hint: '시간표와 기준 데이터를 고칠 수 있어요.' },
  { value: 'super_admin', label: '최고 관리자', hint: '운영 탭과 권한 지정까지 할 수 있어요.' },
]

const levelOf = (u: OpsUser): Level =>
  u.roles.includes('super_admin') ? 'super_admin' : u.roles.includes('admin') ? 'admin' : 'none'

export function UsersPage() {
  const navigate = useNavigate()
  const me = useMe()
  const users = useUsers()
  const [toast, showToast] = useToast()
  const [target, setTarget] = useState<OpsUser | null>(null)

  return (
    <OpsPage
      actions={
        <Button variant="secondary" size="sm" onClick={() => navigate('/upload')}>
          명단 업로드
        </Button>
      }
    >
      <QueryView query={users}>
        {(data) => (
          <div className="flex flex-col gap-4">
            <Table
              rows={data}
              rowKey={(u) => u.email}
              empty="교직원 명단이 비어 있어요. 명단을 먼저 업로드해 주세요."
              minWidth="min-w-[860px]"
              columns={[
                { head: '이름', cell: (u) => u.name, className: 'whitespace-nowrap' },
                { head: '이메일', cell: (u) => u.email },
                {
                  head: '구분',
                  cell: (u) =>
                    u.kind === 'teacher' ? '교사' : u.kind === 'staff' ? '교직원' : '명단 없음',
                },
                { head: '권한', cell: (u) => <LevelTag level={levelOf(u)} /> },
                { head: '로그인', cell: (u) => (u.user_id === null ? '아니요' : '예') },
                { head: '동의', cell: (u) => (u.consented_at ? '예' : '—') },
                {
                  head: '마지막 로그인',
                  cell: (u) => formatDateTime(u.last_login_at),
                  className: TIME_CELL,
                },
                {
                  head: '동작',
                  cell: (u) =>
                    u.user_id === null ? (
                      <span className="text-[13px] text-fg-muted">첫 로그인 뒤 지정</span>
                    ) : u.user_id === me.data?.id ? (
                      <span className="text-[13px] text-fg-muted">본인</span>
                    ) : u.root ? (
                      <span className="text-[13px] text-fg-muted">서버 설정으로 지정</span>
                    ) : (
                      <RowButton
                        tone={levelOf(u) === 'none' ? 'brand' : 'default'}
                        aria-label={`${u.name} 권한 변경`}
                        onClick={() => setTarget(u)}
                      >
                        {levelOf(u) === 'none' ? '관리자 지정' : '변경'}
                      </RowButton>
                    ),
                },
              ]}
            />
            <p className="text-xs leading-[1.5] text-fg-muted">
              교사·교직원 구분은 명단으로만, 관리 권한은 여기서만 지정돼요.
            </p>
          </div>
        )}
      </QueryView>

      <LoginLogs users={users.data ?? []} />

      {target && (
        <RoleModal
          user={target}
          onClose={() => setTarget(null)}
          onDone={() => {
            setTarget(null)
            showToast(`${target.name} 님의 권한을 바꿨어요`)
          }}
        />
      )}
      {toast}
    </OpsPage>
  )
}

function LevelTag({ level }: { level: Level }) {
  if (level === 'none') return <span className="text-fg-muted">—</span>
  return <Tag tone="ok">{LEVELS.find((l) => l.value === level)!.label}</Tag>
}

function RoleModal({
  user,
  onClose,
  onDone,
}: {
  user: OpsUser
  onClose: () => void
  onDone: () => void
}) {
  const current = levelOf(user)
  const [level, setLevel] = useState<Level>(current === 'none' ? 'admin' : current)
  const update = useUpdateRoles()

  function submit() {
    if (level === current) return onClose()
    // super_admin 은 admin 권한을 포함한다
    const roles: AdminRole[] =
      level === 'none' ? [] : level === 'admin' ? ['admin'] : ['admin', 'super_admin']
    update.mutate({ userId: user.user_id!, roles }, { onSuccess: onDone })
  }

  return (
    <ConfirmModal
      title={`${user.name} 님의 권한`}
      confirmLabel="저장"
      pending={update.isPending}
      error={update.error}
      onConfirm={submit}
      onClose={onClose}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">권한</legend>
        {LEVELS.map((l) => (
          <label key={l.value} className="flex cursor-pointer items-start gap-2.5">
            <input
              type="radio"
              name="level"
              className="mt-1 accent-brand-500"
              checked={level === l.value}
              onChange={() => setLevel(l.value)}
            />
            <span>
              <span className="block font-medium text-fg">{l.label}</span>
              {l.hint}
            </span>
          </label>
        ))}
      </fieldset>
    </ConfirmModal>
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
