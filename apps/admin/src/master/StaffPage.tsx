import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@timecode/ui'
import { isSuperAdmin, useMe } from '../auth'
import { josa } from '../josa'
import { Page } from '../layout/Page'
import { TABS } from '../layout/nav'
import { Segmented } from '../pages/changes/fields'
import { FieldInput } from './ResourcePage'
import {
  useDeleteStaff,
  useSaveStaff,
  useSetLevel,
  useStaff,
  type Staff,
  type StaffKind,
  type StaffLevel,
} from './staffApi'
import { blankForm, checkStaff, filterStaff, toStaffBody, type StaffFilter } from './staffForm'
import { Badge, FormDialog, QueryGate, RowButton, SearchInput, Table, inputClass } from './ui'
import { useToast } from './useToast'

const KINDS: { value: StaffKind; label: string }[] = [
  { value: 'teacher', label: '교사' },
  { value: 'staff', label: '직원' },
]
const LEVELS: { value: StaffLevel; label: string }[] = [
  { value: 'none', label: '조회만' },
  { value: 'admin', label: '관리자' },
  { value: 'super_admin', label: '최고 관리자' },
]
const levelLabel = (level: StaffLevel) => LEVELS.find((l) => l.value === level)!.label
const muted = 'text-fg-secondary'

/** 교사·직원·관리 권한을 한 목록에서 다룬다. 구분은 편집 창, 권한은 표에서 바로 바꾼다. */
export function StaffPage() {
  const navigate = useNavigate()
  const me = useMe()
  const list = useStaff()
  const save = useSaveStaff()
  const remove = useDeleteStaff()
  const toast = useToast()
  const [kind, setKind] = useState<StaffFilter>('all')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<{ row: Staff | null; form: typeof blankForm } | null>(null)
  const [deleting, setDeleting] = useState<Staff | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const all = list.data ?? []
  const rows = filterStaff(all, kind, query)
  const count = (k: StaffKind) => all.filter((p) => p.kind === k).length

  function open(row: Staff | null) {
    save.reset()
    setProblem(null)
    setEditing({
      row,
      form: row
        ? {
            name: row.name,
            email: row.email ?? '',
            kind: row.kind ?? 'staff',
            subjects: row.subjects.join(', '),
          }
        : { ...blankForm, kind: kind === 'staff' ? 'staff' : 'teacher' },
    })
  }

  function submit() {
    if (!editing) return
    const { row, form } = editing
    const body = toStaffBody(form)
    const found = checkStaff(body, row)
    setProblem(found)
    if (found) return
    save.mutate(
      { row, body },
      {
        onSuccess: () => {
          setEditing(null)
          toast.show(row ? '수정 내용을 저장했어요.' : `${body.name} 님을 추가했어요.`)
        },
      },
    )
  }

  const set = (change: Partial<typeof blankForm>) =>
    setEditing((e) => e && { ...e, form: { ...e.form, ...change } })

  return (
    <Page
      title="교직원"
      description="교사와 직원, 관리 권한을 한곳에서 관리해요."
      tabs={TABS.master}
      actions={
        <span className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => navigate('/upload')}>
            엑셀 업로드
          </Button>
          <Button size="sm" disabled={!list.data} onClick={() => open(null)}>
            교직원 추가
          </Button>
        </span>
      }
    >
      <QueryGate queries={[list, me]}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full max-w-72">
            <Segmented<StaffFilter>
              value={kind}
              onChange={setKind}
              options={[
                { value: 'all', label: `전체 ${all.length}` },
                { value: 'teacher', label: `교사 ${count('teacher')}` },
                { value: 'staff', label: `직원 ${count('staff')}` },
              ]}
            />
          </div>
          <SearchInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="이름·이메일·과목 검색"
            aria-label="이름·이메일·과목 검색"
          />
        </div>
        <Table
          label="교직원"
          rows={rows}
          rowKey={(p) => p.key}
          empty={all.length ? '조건에 맞는 교직원이 없어요.' : '등록된 교직원이 없어요.'}
          columns={[
            { label: '이름', render: (p) => p.name },
            {
              label: '구분',
              render: (p) => (
                <Badge>{KINDS.find((k) => k.value === p.kind)?.label ?? '명단 없음'}</Badge>
              ),
            },
            {
              label: '이메일',
              className: muted,
              render: (p) => p.email ?? <span className="text-fg-muted">없음 (로그인 불가)</span>,
            },
            { label: '담당 과목', render: (p) => p.subjects.join(', ') || '—' },
            {
              label: '권한',
              render: (p) => (
                <LevelCell
                  person={p}
                  canEdit={!!me.data && isSuperAdmin(me.data)}
                  isMe={!!me.data && me.data.email === p.email}
                  onDone={(level) =>
                    toast.show(
                      `${p.name} 님의 권한을 ${josa(levelLabel(level), '으로', '로')} 바꿨어요.`,
                    )
                  }
                />
              ),
            },
            {
              label: '로그인',
              className: muted,
              render: (p) => (p.logged_in ? '함' : '아직 안 함'),
            },
            {
              label: '관리',
              className: 'w-px',
              render: (p) =>
                p.kind && (
                  <span className="flex gap-1">
                    <RowButton aria-label={`${p.name} 편집`} onClick={() => open(p)}>
                      편집
                    </RowButton>
                    <RowButton
                      aria-label={`${p.name} 삭제`}
                      onClick={() => {
                        remove.reset()
                        setDeleting(p)
                      }}
                    >
                      삭제
                    </RowButton>
                  </span>
                ),
            },
          ]}
        />
        <p className="text-xs leading-[1.5] text-fg-muted">
          관리자는 시간표와 기준 데이터를 고칠 수 있고, 최고 관리자는 운영 탭과 권한 지정까지 할 수
          있어요. 권한은 첫 로그인 전에도 지정할 수 있어요.
        </p>
      </QueryGate>

      {editing && (
        <FormDialog
          title={editing.row ? '교직원 편집' : '교직원 추가'}
          submitLabel="저장"
          pending={save.isPending}
          error={problem ?? save.error}
          onSubmit={submit}
          onClose={() => setEditing(null)}
        >
          <div
            role="group"
            aria-label="구분"
            className="flex flex-col gap-1.5 text-[13px] leading-[1.4] text-fg-secondary"
          >
            구분
            <Segmented
              value={editing.form.kind}
              onChange={(value) => set({ kind: value })}
              options={KINDS}
            />
            <span className="text-xs text-fg-muted">
              {editing.form.kind === 'teacher'
                ? '시간표에 수업을 배정할 수 있어요.'
                : '수업 없이 로그인만 해요.'}
            </span>
          </div>
          <FieldInput
            field={{
              name: 'name',
              label: '이름',
              hint: "동명이인은 '홍길동A'처럼 구분해 주세요.",
            }}
            value={editing.form.name}
            onChange={(v) => set({ name: String(v) })}
          />
          <FieldInput
            field={{
              name: 'email',
              label: editing.form.kind === 'teacher' ? '학교 이메일 (선택)' : '학교 이메일',
              kind: 'email',
              placeholder: 'hong@bssm.hs.kr',
              hint:
                editing.form.kind === 'teacher'
                  ? '비워 두면 시간표에는 나오지만 로그인할 수 없어요.'
                  : '이 계정으로만 로그인할 수 있어요.',
            }}
            value={editing.form.email}
            onChange={(v) => set({ email: String(v) })}
          />
          {editing.form.kind === 'teacher' && (
            <FieldInput
              field={{
                name: 'subjects',
                label: '담당 과목',
                placeholder: '프로그래밍, 자료구조',
                hint: '여러 개면 쉼표로 구분해 주세요.',
              }}
              value={editing.form.subjects}
              onChange={(v) => set({ subjects: String(v) })}
            />
          )}
        </FormDialog>
      )}

      {deleting && (
        <FormDialog
          title={`${deleting.name} 삭제`}
          submitLabel="삭제"
          pending={remove.isPending}
          error={remove.error}
          onSubmit={() =>
            remove.mutate(deleting, {
              onSuccess: () => {
                setDeleting(null)
                toast.show(`${deleting.name} 님을 삭제했어요.`)
              },
            })
          }
          onClose={() => setDeleting(null)}
        >
          <p className="text-sm leading-[1.6] text-fg-secondary">
            지우면 더는 로그인할 수 없고 권한도 없어져요. 시간표에 수업이 있는 교사는 지울 수
            없어요.
          </p>
        </FormDialog>
      )}
      {toast.node}
    </Page>
  )
}

function LevelCell({
  person,
  canEdit,
  isMe,
  onDone,
}: {
  person: Staff
  canEdit: boolean
  isMe: boolean
  onDone: (level: StaffLevel) => void
}) {
  const update = useSetLevel()
  const label = levelLabel(person.level)
  if (person.root) return <span className={muted}>{label} (서버 설정)</span>
  if (isMe) return <span className={muted}>{label} (본인)</span>
  if (person.roster_id === null) return <span className="text-fg-muted">이메일 필요</span>
  if (!canEdit) return <span className={muted}>{label}</span>
  const rosterId = person.roster_id
  return (
    <span className="flex flex-col gap-1">
      <select
        aria-label={`${person.name} 권한`}
        className={`${inputClass} h-9 px-2`}
        disabled={update.isPending}
        value={update.isPending ? update.variables.level : person.level}
        onChange={(e) => {
          const level = e.target.value as StaffLevel
          update.mutate({ rosterId, level }, { onSuccess: () => onDone(level) })
        }}
      >
        {LEVELS.map((l) => (
          <option key={l.value} value={l.value}>
            {l.label}
          </option>
        ))}
      </select>
      {update.error && (
        <span role="alert" className="text-xs text-cancel-fg">
          {update.error.message}
        </span>
      )}
    </span>
  )
}
