import { useState } from 'react'
import { Button, cn } from '@timecode/ui'
import { FormDialog, RowButton, Table, type Column } from '../master/ui'
import { Select } from '../timetable/Select'
import { LessonDialog } from './LessonDialog'
import { hoursOf, removeLesson, SLOTS, type Plan, type PlanLesson } from './model'
import type { PlanStore } from './usePlan'
import type { PlanData } from './usePlanData'

type Props = { plan: Plan; store: PlanStore; data: PlanData }

/** 학급마다 무엇을 몇 시간, 누가, 어디서 가르치는지 */
export function LessonsStep({ plan, store, data }: Props) {
  const [groupId, setGroupId] = useState(0)
  const [teacherId, setTeacherId] = useState(0)
  const [editing, setEditing] = useState<PlanLesson | 'new' | null>(null)
  const [removing, setRemoving] = useState<PlanLesson | null>(null)
  const room = SLOTS - plan.closed.length

  const used = new Set(plan.lessons.flatMap((l) => l.teacherIds))
  const order = new Map(data.groups.map((g, i) => [g.id, i]))
  const rows = plan.lessons
    .filter((l) => !groupId || l.groupIds.includes(groupId))
    .filter((l) => !teacherId || l.teacherIds.includes(teacherId))
    .sort(
      (a, b) =>
        (order.get(a.groupIds[0]!) ?? 0) - (order.get(b.groupIds[0]!) ?? 0) ||
        data.subject(a.subjectId).localeCompare(data.subject(b.subjectId), 'ko'),
    )
  const total = (id: number) =>
    plan.lessons.reduce((n, l) => n + (l.groupIds.includes(id) ? hoursOf(l) : 0), 0)

  const columns: Column<PlanLesson>[] = [
    { label: '학급', render: (l) => l.groupIds.map(data.group).join(', ') },
    { label: '과목', render: (l) => data.subject(l.subjectId) },
    { label: '교사', render: (l) => l.teacherIds.map(data.teacher).join(', ') || '없음' },
    { label: '교실', render: (l) => (l.roomId === null ? '홈교실' : data.room(l.roomId)) },
    { label: '주당 시수', render: hoursOf, className: 'font-mono text-[13px]' },
    { label: '묶음', render: (l) => l.blocks.join(' + '), className: 'font-mono text-[13px]' },
    {
      label: '관리',
      className: 'pr-0',
      render: (l) => (
        <span className="flex gap-1">
          <RowButton onClick={() => setEditing(l)}>수정</RowButton>
          <RowButton onClick={() => setRemoving(l)}>삭제</RowButton>
        </span>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-5">
      <section aria-label="학급별 시수" className="flex flex-col gap-2">
        <ul className="flex flex-wrap gap-2">
          {data.groups.map((g) => {
            const hours = total(g.id)
            return (
              <li key={g.id}>
                <button
                  type="button"
                  aria-pressed={groupId === g.id}
                  onClick={() => setGroupId(groupId === g.id ? 0 : g.id)}
                  className={cn(
                    'rounded-md border px-2.5 py-1.5 text-[13px]',
                    groupId === g.id ? 'border-brand-500 bg-brand-50' : 'border-line-strong',
                  )}
                >
                  {g.code}{' '}
                  <span
                    className={cn('font-mono', hours > room ? 'text-cancel-fg' : 'text-fg-muted')}
                  >
                    {hours}/{room}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <p className="text-xs text-fg-muted">넣은 시수 / 일주일에 수업할 수 있는 시간</p>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Select
          aria-label="교사"
          value={teacherId}
          onChange={(e) => setTeacherId(Number(e.target.value))}
        >
          <option value={0}>전체 교사</option>
          {data.teachers
            .filter((t) => used.has(t.id))
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
        </Select>
        <Button size="sm" onClick={() => setEditing('new')}>
          수업 추가
        </Button>
      </div>
      <Table
        label="수업 목록"
        columns={columns}
        rows={rows}
        rowKey={(l) => l.id}
        empty="수업이 없어요. ‘수업 추가’로 과목과 시수를 넣어 주세요."
      />

      {editing && (
        <LessonDialog
          plan={plan}
          data={data}
          lesson={editing === 'new' ? null : editing}
          groupId={groupId}
          onSave={(next) => {
            store.set(next)
            setEditing(null)
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {removing && (
        <FormDialog
          title="수업을 지울까요?"
          submitLabel="지우기"
          pending={false}
          onClose={() => setRemoving(null)}
          onSubmit={() => {
            store.set(removeLesson(plan, removing.id))
            setRemoving(null)
          }}
        >
          <p className="text-sm text-fg-secondary">
            {removing.groupIds.map(data.group).join(', ')} {data.subject(removing.subjectId)}{' '}
            {hoursOf(removing)}시간이 목록과 배치에서 빠져요.
          </p>
        </FormDialog>
      )}
    </div>
  )
}
