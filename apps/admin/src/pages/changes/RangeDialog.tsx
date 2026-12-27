import { useState } from 'react'
import type { BoardRead } from '@timecode/api'
import { cn } from '@timecode/ui'
import { classesOf, PERIODS } from '../../timetable/week'
import { useBoard } from '../../schedule/queries'
import { CheckLine } from './CheckLine'
import { ChangeDialog, MemoInput } from './ChangeDialog'
import { rangeChanges, type RangeForm, type RangeScope } from './changeForm'
import { Field, FieldGroup, IdSelect, inputClass, Segmented } from './fields'
import { useSaveChanges } from './useSaveChanges'

const SCOPES: { value: RangeScope; label: string }[] = [
  { value: 'group', label: '반' },
  { value: 'grade', label: '학년' },
  { value: 'all', label: '전체' },
  { value: 'teacher', label: '교사' },
]

type Props = {
  board: BoardRead
  /** 누른 칸에서 채운 값 */
  initial: Pick<RangeForm, 'type' | 'date'> & Partial<RangeForm>
  onClose: () => void
}

/** 행사처리·휴강: 적용범위와 교시를 골라 한꺼번에 건다 */
export function RangeDialog({ board, initial, onClose }: Props) {
  const [form, setForm] = useState<RangeForm>({
    scope: 'all',
    groupId: null,
    grade: null,
    teacherId: null,
    periods: [],
    allDay: false,
    ...initial,
  })
  const [memo, setMemo] = useState('')
  const patch = (p: Partial<RangeForm>) => setForm((f) => ({ ...f, ...p }))
  const event = form.type === 'event'
  // 날짜를 다른 주로 옮겨도 반·교사 목록은 같아서 화면에 있던 것을 그대로 쓴다
  const current = useBoard(form.date).data ?? board
  const classes = classesOf(current)
  const grades = [...new Set(classes.flatMap((g) => g.grade ?? []))].sort()
  const save = useSaveChanges(
    rangeChanges(form, current.groups),
    memo,
    event ? '행사를 등록했어요' : '휴강을 등록했어요',
    onClose,
  )
  return (
    <ChangeDialog
      title={event ? '행사처리' : '휴강'}
      onClose={onClose}
      onSubmit={save.run}
      disabled={save.disabled}
      pending={save.pending}
      error={save.error}
      status={save.ready && <CheckLine {...save.validation} />}
    >
      {event && (
        <MemoInput label="행사명" placeholder="예: 진로 특강" value={memo} onChange={setMemo} />
      )}
      <Field label="일자">
        <input
          type="date"
          required
          className={inputClass}
          value={form.date}
          onChange={(e) => patch({ date: e.target.value })}
        />
      </Field>
      <FieldGroup label="적용범위">
        <Segmented options={SCOPES} value={form.scope} onChange={(scope) => patch({ scope })} />
      </FieldGroup>
      {form.scope === 'group' && (
        <Field label="반">
          <IdSelect
            placeholder="반 선택"
            value={form.groupId}
            onChange={(groupId) => patch({ groupId })}
            options={classes.map((g) => ({ value: g.id, label: g.code }))}
          />
        </Field>
      )}
      {form.scope === 'grade' && (
        <Field label="학년">
          <IdSelect
            placeholder="학년 선택"
            value={form.grade}
            onChange={(grade) => patch({ grade })}
            options={grades.map((g) => ({ value: g, label: `${g}학년` }))}
          />
        </Field>
      )}
      {form.scope === 'teacher' && (
        <Field label="교사">
          <IdSelect
            placeholder="교사 선택"
            value={form.teacherId}
            onChange={(teacherId) => patch({ teacherId })}
            options={current.teachers.map((t) => ({ value: t.id, label: t.name }))}
          />
        </Field>
      )}
      <FieldGroup label="교시">
        <PeriodPicker
          periods={form.periods}
          allDay={form.allDay}
          onChange={(periods, allDay) => patch({ periods, allDay })}
        />
      </FieldGroup>
      {!event && <MemoInput value={memo} onChange={setMemo} />}
    </ChangeDialog>
  )
}

function PeriodPicker({
  periods,
  allDay,
  onChange,
}: {
  periods: number[]
  allDay: boolean
  onChange: (periods: number[], allDay: boolean) => void
}) {
  const item = (active: boolean) =>
    cn(
      'h-9 min-w-9 rounded-md border px-2 text-[13px] font-medium',
      active
        ? 'border-fg bg-fg text-white'
        : 'border-line-strong text-fg-secondary hover:bg-subtle',
    )
  return (
    <div className="flex flex-wrap gap-1.5">
      <button
        type="button"
        aria-pressed={allDay}
        className={item(allDay)}
        onClick={() => onChange([], !allDay)}
      >
        종일
      </button>
      {PERIODS.map((n) => {
        const active = periods.includes(n)
        return (
          <button
            key={n}
            type="button"
            aria-label={`${n}교시`}
            aria-pressed={active}
            className={item(active)}
            onClick={() =>
              onChange(active ? periods.filter((p) => p !== n) : [...periods, n], false)
            }
          >
            {n}
          </button>
        )
      })}
    </div>
  )
}
