import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import type {
  BoardCell,
  ChangeCreate,
  ChangeScope,
  ChangeValidation,
  FreeTeachersRead,
} from '@timecode/api'
import { Button, cn } from '@timecode/ui'
import { Page } from '../../layout/Page'
import {
  dayName,
  nextSchoolDay,
  periodLabel,
  shortDate,
  today,
  weekday,
} from '../../schedule/dates'
import { query, request } from '../../schedule/http'
import { useLockToggle } from '../../schedule/locks'
import { namesOf } from '../../schedule/names'
import { useBoard, useScheduleMutation } from '../../schedule/queries'
import { showSnackbar } from '../../schedule/snackbarStore'
import { UndoButtons } from '../../schedule/UndoButtons'
import { useUndo } from '../../schedule/useUndo'
import {
  buildChanges,
  dayCells,
  hasLesson,
  previewDay,
  type ChangeForm,
  type ChangeKind,
} from './changeForm'
import { DaySettings } from './DaySettings'
import { Field, FieldGroup, IdSelect, inputClass, Segmented } from './fields'
import { PreviewStrip } from './PreviewStrip'
import { Validation } from './Validation'

const PERIODS = [1, 2, 3, 4, 5, 6, 7]
const KINDS: { value: ChangeKind | 'day'; label: string }[] = [
  { value: 'swap', label: '교체' },
  { value: 'substitute', label: '보강' },
  { value: 'cancel', label: '휴강' },
  { value: 'room', label: '교실변경' },
  { value: 'event', label: '행사' },
  { value: 'day', label: '휴일·교시표' },
]
const SCOPES: { value: ChangeScope; label: string }[] = [
  { value: 'group', label: '학급' },
  { value: 'teacher', label: '교사' },
  { value: 'all', label: '전체' },
]

/** 칸을 다시 골라야 할 때 비우는 값 */
const CLEARED = {
  periods: [],
  allDay: false,
  periodB: null,
  newTeacherId: null,
  replacedTeacherId: null,
  subjectId: null,
  roomId: null,
} satisfies Partial<ChangeForm>

/** 이력·경고 화면의 "보기"가 ?date=&group= 로 들어온다 */
function initialForm(params: URLSearchParams): ChangeForm {
  const param = params.get('date') ?? ''
  const date = /^\d{4}-\d{2}-\d{2}$/.test(param) ? param : nextSchoolDay(today())
  return {
    kind: 'swap',
    scope: 'group',
    date,
    dateB: date,
    groupId: Number(params.get('group')) || null,
    teacherId: null,
    memo: '',
    ...CLEARED,
  }
}

export function ChangePage() {
  const [params] = useSearchParams()
  const [form, setForm] = useState(() => initialForm(params))
  const [isDay, setIsDay] = useState(false)

  const kindField = (
    <FieldGroup label="종류">
      <Segmented
        options={KINDS}
        value={isDay ? 'day' : form.kind}
        onChange={(kind) => {
          setIsDay(kind === 'day')
          if (kind !== 'day') setForm((f) => ({ ...f, ...CLEARED, kind }))
        }}
      />
    </FieldGroup>
  )
  return (
    <Page
      title="변경 등록"
      description="기본 시간표를 날짜 단위로 덮어써요. 우선순위 휴일 › 교시표 › 전체 › 교사 › 학급 › 기본"
      actions={<UndoButtons />}
    >
      {isDay ? (
        <DaySettings kindField={kindField} initialDate={form.date} />
      ) : (
        <ChangeEditor form={form} setForm={setForm} kindField={kindField} />
      )}
    </Page>
  )
}

type EditorProps = {
  form: ChangeForm
  setForm: React.Dispatch<React.SetStateAction<ChangeForm>>
  kindField: React.ReactNode
}

function ChangeEditor({ form, setForm, kindField }: EditorProps) {
  const { kind, date, groupId } = form
  const patch = (p: Partial<ChangeForm>) => setForm((f) => ({ ...f, ...p }))
  const period = form.periods[0] ?? null
  const perCell = kind === 'swap' || kind === 'substitute' || kind === 'room'
  const scope = perCell ? 'group' : form.scope

  const boardA = useBoard(date)
  const boardB = useBoard(form.dateB)
  const board = boardA.data ?? boardB.data
  const names = namesOf(board)
  const cellsA = dayCells([boardA.data], date)
  const cellsB = dayCells([boardB.data], form.dateB)
  const cell = cellsA.find((c) => c.group_id === groupId && c.period_number === period)

  const changes = buildChanges({ ...form, scope }, cellsA, cellsB)
  const ready = changes.length > 0
  const validation = useQuery({
    queryKey: ['admin', 'validate', changes],
    queryFn: () => request<ChangeValidation>('POST', '/api/changes/validate', { changes }),
    enabled: ready,
    staleTime: 0,
    retry: false,
  })

  const { undo } = useUndo()
  const submit = useScheduleMutation(
    async () => {
      const memo = form.memo.trim() || null
      if (kind === 'swap')
        await request('POST', '/api/changes/swap', {
          source: { date, period_number: period, group_id: groupId },
          target: { date: form.dateB, period_number: form.periodB, group_id: groupId },
          memo,
        })
      else
        await request('POST', '/api/changes/batch', {
          changes: changes.map((c): ChangeCreate => ({ ...c, memo })),
        })
      return kind === 'swap' ? '교체를 등록했어요' : `변경 ${changes.length}건을 등록했어요`
    },
    (message) => {
      showSnackbar(message, { label: '되돌리기', run: () => undo.mutate(undefined) })
      patch({ ...CLEARED, memo: '' })
    },
  )

  const cellLabel = (c: BoardCell) =>
    [
      `${c.period_number}교시`,
      names.subject(c.subject_id),
      c.teacher_ids.map(names.teacher).join(', '),
      c.locked && '고정됨',
    ]
      .filter(Boolean)
      .join(' · ')
  /** 고정된 칸은 못 바꾸고, 교체는 백엔드가 교사 한 명인 수업만 받는다 */
  const fixed = (c: BoardCell) => c.locked || (kind === 'swap' && c.teacher_ids.length !== 1)
  const lessonOptions = (cells: BoardCell[]) =>
    cells
      .filter((c) => c.group_id === groupId && hasLesson(c))
      .map((c) => ({ value: c.period_number, label: cellLabel(c), disabled: fixed(c) }))
  /** 교체는 빈 칸(또는 휴강)으로 옮기는 것도 된다. 행사 칸은 안 된다 */
  const targetOptions = PERIODS.flatMap((n) => {
    if (form.dateB === date && n === period) return []
    const c = cellsB.find((x) => x.group_id === groupId && x.period_number === n)
    if (c?.status === 'event') return []
    return [
      hasLesson(c)
        ? { value: n, label: cellLabel(c), disabled: fixed(c) }
        : { value: n, label: `${n}교시 · 빈 칸`, disabled: c?.locked },
    ]
  })

  const dayOff = (b: typeof boardA, d: string) =>
    !!d && (weekday(d) > 5 || !!b.data?.days.find((x) => x.date === d)?.day_off)
  const offA = dayOff(boardA, date)
  const blocked = validation.isFetching || !validation.data?.ok || submit.isPending

  return (
    <div className="flex flex-col gap-8 lg:flex-row lg:gap-12">
      <form
        className="flex w-full shrink-0 flex-col gap-6 lg:w-[440px]"
        onSubmit={(e) => {
          e.preventDefault()
          if (ready && !blocked) submit.mutate(undefined)
        }}
      >
        {kindField}
        <Field label="날짜">
          <input
            type="date"
            required
            className={inputClass}
            value={date}
            onChange={(e) => patch({ ...CLEARED, date: e.target.value, dateB: e.target.value })}
          />
        </Field>

        {!perCell && (
          <FieldGroup label="대상">
            <Segmented
              options={SCOPES}
              value={form.scope}
              onChange={(value) => patch({ scope: value })}
            />
          </FieldGroup>
        )}
        {scope === 'group' && (
          <Field label="학급">
            <IdSelect
              placeholder="학급 선택"
              value={groupId}
              onChange={(id) => patch({ ...CLEARED, groupId: id })}
              options={board?.groups.map((g) => ({ value: g.id, label: g.code })) ?? []}
            />
          </Field>
        )}
        {scope === 'teacher' && (
          <Field label="교사">
            <IdSelect
              placeholder="교사 선택"
              value={form.teacherId}
              onChange={(id) => patch({ teacherId: id })}
              options={board?.teachers.map((t) => ({ value: t.id, label: t.name })) ?? []}
            />
          </Field>
        )}

        {perCell && (
          <Field label={kind === 'swap' ? 'A 칸' : '수업'}>
            <IdSelect
              placeholder={groupId ? '수업 선택' : '학급을 먼저 골라 주세요'}
              disabled={!groupId || offA}
              value={period}
              onChange={(n) => patch({ ...CLEARED, periods: n ? [n] : [] })}
              options={lessonOptions(cellsA)}
            />
          </Field>
        )}
        {kind === 'swap' && (
          <>
            <Field label="B 날짜">
              <input
                type="date"
                required
                className={inputClass}
                value={form.dateB}
                onChange={(e) => patch({ dateB: e.target.value, periodB: null })}
              />
            </Field>
            <Field label="B 칸">
              <IdSelect
                placeholder={period ? '바꿀 칸 선택' : 'A 칸을 먼저 골라 주세요'}
                disabled={!period || dayOff(boardB, form.dateB)}
                value={form.periodB}
                onChange={(n) => patch({ periodB: n })}
                options={targetOptions}
              />
            </Field>
          </>
        )}
        {!perCell && (
          <FieldGroup label="교시">
            <PeriodPicker
              periods={form.periods}
              allDay={form.allDay}
              onChange={(periods, allDay) => patch({ periods, allDay })}
            />
          </FieldGroup>
        )}

        {kind === 'substitute' && cell && (
          <>
            {cell.teacher_ids.length > 1 && (
              <Field label="빠지는 교사">
                <IdSelect
                  placeholder="교사 선택"
                  value={form.replacedTeacherId}
                  onChange={(id) => patch({ replacedTeacherId: id })}
                  options={cell.teacher_ids.map((id) => ({ value: id, label: names.teacher(id) }))}
                />
              </Field>
            )}
            <FreeTeacherList
              date={date}
              period={cell.period_number}
              value={form.newTeacherId}
              onChange={(id) => patch({ newTeacherId: id })}
            />
            <Field label="과목">
              <IdSelect
                placeholder={`그대로 (${names.subject(cell.subject_id)})`}
                value={form.subjectId}
                onChange={(id) => patch({ subjectId: id })}
                options={
                  board?.subjects
                    .filter((s) => s.id !== cell.subject_id)
                    .map((s) => ({ value: s.id, label: s.name })) ?? []
                }
              />
            </Field>
          </>
        )}
        {kind === 'room' && cell && (
          <Field label="바꿀 교실">
            <IdSelect
              placeholder="교실 선택"
              value={form.roomId}
              onChange={(id) => patch({ roomId: id })}
              options={
                board?.rooms
                  .filter((r) => r.id !== cell.room_id)
                  .map((r) => {
                    const user = cellsA.find(
                      (c) =>
                        c.room_id === r.id &&
                        c.period_number === period &&
                        hasLesson(c) &&
                        c !== cell,
                    )
                    return {
                      value: r.id,
                      label: user ? `${r.name} · ${names.group(user.group_id)} 사용 중` : r.name,
                      disabled: !!user,
                    }
                  }) ?? []
              }
            />
          </Field>
        )}

        {/* 비로그인 응답에서는 메모가 빠진다 (TCB-35) */}
        <Field label="사유 (로그인한 교직원에게만 보여요)">
          <input
            className={inputClass}
            value={form.memo}
            placeholder="예: 교사 출장"
            onChange={(e) => patch({ memo: e.target.value })}
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => patch({ ...CLEARED, memo: '', dateB: date })}
          >
            취소
          </Button>
          <Button type="submit" disabled={!ready || blocked}>
            등록
          </Button>
        </div>
      </form>

      <div className="flex min-w-0 flex-1 flex-col gap-6">
        <Preview
          form={{ ...form, scope }}
          changes={changes}
          boards={[boardA, boardB]}
          dayOff={offA}
        />
        <Validation
          ready={ready}
          isPending={validation.isPending || validation.isFetching}
          error={validation.error}
          data={validation.data}
        />
      </div>
    </div>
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

/** 그 시간에 비어 있는 교사. 그날 수업이 적은 순서로 온다 */
function FreeTeacherList({
  date,
  period,
  value,
  onChange,
}: {
  date: string
  period: number
  value: number | null
  onChange: (id: number) => void
}) {
  const free = useQuery({
    queryKey: ['admin', 'free-teachers', date, period],
    queryFn: () =>
      request<FreeTeachersRead>(
        'GET',
        `/api/free/teachers${query({ date, period_number: period })}`,
      ),
  })
  const teachers = free.data?.periods[0]?.teachers ?? []
  return (
    <FieldGroup label="보강 교사 (공강, 그날 수업이 적은 순)">
      {free.isPending ? (
        <p className="text-sm text-fg-muted">불러오는 중…</p>
      ) : free.isError ? (
        <p className="text-sm text-cancel-fg">공강 교사를 불러오지 못했어요.</p>
      ) : teachers.length === 0 ? (
        <p className="text-sm text-fg-muted">이 시간에 비어 있는 교사가 없어요.</p>
      ) : (
        <div className="max-h-60 overflow-y-auto rounded-md border border-line-strong">
          {teachers.map((t) => (
            <label
              key={t.id}
              className={cn(
                'flex cursor-pointer items-center gap-3 border-b border-line px-3 py-2.5 text-sm text-fg last:border-b-0',
                value === t.id ? 'bg-subtle font-medium' : 'hover:bg-subtle/60',
              )}
            >
              <input
                type="radio"
                name="free-teacher"
                className="accent-brand-500"
                checked={value === t.id}
                onChange={() => onChange(t.id)}
              />
              <span>{t.name}</span>
              <span className="min-w-0 flex-1 truncate text-xs font-normal text-fg-muted">
                {t.subjects.join(', ')}
              </span>
              <span className="text-xs font-normal text-fg-secondary">{t.day_hours}시간</span>
            </label>
          ))}
        </div>
      )}
    </FieldGroup>
  )
}

function Preview({
  form,
  changes,
  boards,
  dayOff,
}: {
  form: ChangeForm
  changes: ChangeCreate[]
  boards: [ReturnType<typeof useBoard>, ReturnType<typeof useBoard>]
  dayOff: boolean
}) {
  const [weekly, setWeekly] = useState(false)
  const lock = useLockToggle()
  const [boardA, boardB] = boards
  const note = (text: string) => <p className="text-sm text-fg-muted">{text}</p>

  if (!form.date) return note('날짜를 골라 주세요.')
  if (boardA.isError) return note('시간표를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.')
  if (boardA.isPending) return note('시간표를 불러오는 중…')
  if (dayOff) return note(`${shortDate(form.date)}은 휴일이거나 학기 중이 아니라 수업이 없어요.`)

  const names = namesOf(boardA.data)
  if (form.scope === 'all') {
    if (!changes.length) return note('교시를 고르면 여기에 미리 보여요.')
    const label = form.kind === 'event' ? '행사로 바뀌어요' : '휴강이 돼요'
    return (
      <p className="text-sm text-fg">
        {shortDate(form.date)} {periodLabel(form.periods)}, 전체 학급 수업이 {label}.
      </p>
    )
  }

  const isTeacher = form.scope === 'teacher'
  const target = isTeacher ? form.teacherId : form.groupId
  if (!target) return note(`${isTeacher ? '교사를' : '학급을'} 고르면 그날 시간표가 보여요.`)

  const strip = (date: string, board: ReturnType<typeof useBoard>) => {
    const cells = dayCells([board.data], date)
    const mine = previewDay(cells, changes, date).filter((c) =>
      isTeacher
        ? c.teacher_ids.includes(target) || c.base?.teacher_ids.includes(target)
        : c.group_id === target,
    )
    return (
      <PreviewStrip
        key={date}
        title={`미리보기 · ${isTeacher ? names.teacher(target) : names.group(target)} ${shortDate(date)}`}
        cells={mine}
        names={names}
        periods={PERIODS}
        showGroup={isTeacher}
        lockDisabled={!lock.ready || lock.toggle.isPending}
        onToggleLock={
          isTeacher
            ? undefined
            : (n) => {
                const cell = cells.find((c) => c.group_id === target && c.period_number === n)
                if (cell) lock.toggle.mutate({ date, cell, weekly })
              }
        }
      />
    )
  }
  return (
    <>
      {strip(form.date, boardA)}
      {form.kind === 'swap' && form.dateB && form.dateB !== form.date && strip(form.dateB, boardB)}
      {!isTeacher && (
        <label className="-mt-3 flex items-center gap-2 text-xs text-fg-secondary">
          <input
            type="checkbox"
            className="accent-brand-500"
            checked={weekly}
            onChange={(e) => setWeekly(e.target.checked)}
          />
          칸을 고정할 때 매주 {dayName(form.date)}요일에 고정
        </label>
      )}
    </>
  )
}
