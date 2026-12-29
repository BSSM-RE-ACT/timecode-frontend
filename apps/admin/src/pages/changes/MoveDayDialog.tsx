import { useState } from 'react'
import type { BoardRead, CellRef } from '@timecode/api'
import { cn } from '@timecode/ui'
import { shortDate } from '../../schedule/dates'
import { findCell } from '../../timetable/board'
import { classesOf } from '../../timetable/week'
import { lessonRun } from './cellChange'
import { ChangeDialog, MemoInput, More } from './ChangeDialog'
import { hasLesson } from './changeForm'
import { CheckLine } from './CheckLine'
import { Field, FieldGroup, IdSelect, inputClass, Segmented } from './fields'
import { placesOf, planKey, type Move, type MovePlan } from './moveDay'
import { periodRange } from './text'
import { useMoveDay, type Who } from './useMoveDay'

type Props = { board: BoardRead; cell?: CellRef; date: string; onClose: () => void }

const STEP = 3
const MAX_AHEAD = 4
const WHO: { value: Who['kind']; label: string }[] = [
  { value: 'group', label: '반' },
  { value: 'teacher', label: '선생님' },
]

/** 한 반이나 한 선생님이 하루에 못 하게 된 수업을 고르면 옮길 다른 날을 권하고 한 번에 저장한다 */
export function MoveDayDialog({ board: opened, cell, date: shown, onClose }: Props) {
  const [who, setWho] = useState<Who>({ kind: 'group', id: cell?.group_id ?? null })
  const [date, setDate] = useState(cell?.date ?? shown)
  const [periods, setPeriods] = useState<number[] | null>(() =>
    cell ? lessonRun(opened, cell).map((r) => r.period_number) : [],
  )
  const [ahead, setAhead] = useState(1)
  const [chosen, setChosen] = useState<string | null>(null)
  const [count, setCount] = useState(STEP)
  const [memo, setMemo] = useState('')
  const day = useMoveDay({ who, date, periods, ahead, chosen, count, memo }, onClose)
  const { board, plans, plan, sources } = day

  const teacher = who.kind === 'teacher'
  /** 고른 수업이 달라지면 추천도 처음부터 */
  const restart = () => {
    setChosen(null)
    setCount(STEP)
    setAhead(1)
    day.resetError()
  }
  /** 선생님은 보통 그날을 통째로 비우므로 수업을 모두 골라 둔다 */
  const pickWho = (next: Who) => {
    setWho(next)
    setPeriods(next.kind === 'teacher' ? null : [])
    restart()
  }
  const code = (at: CellRef) => opened.groups.find((g) => g.id === at.group_id)?.code ?? ''
  const subject = (at: CellRef) => {
    const c = board && findCell(board, at)
    return hasLesson(c) ? (board!.subjects.find((s) => s.id === c.subject_id)?.name ?? '') : ''
  }
  const name = (at: CellRef) => (teacher ? `${code(at)} ${subject(at)}` : subject(at))
  const codes = (cells: CellRef[]) => [...new Set(cells.map(code))].join('·')
  const subjects = (cells: CellRef[]) =>
    [...new Set(cells.map((at) => subject(at) || '빈 시간'))].join('·')

  const link = 'w-fit text-[13px] text-fg-muted hover:text-fg'
  const wider = ahead < MAX_AHEAD && (
    <button type="button" className={link} onClick={() => setAhead(ahead + 1)}>
      한 주 더 찾기
    </button>
  )
  const chosenPeriods = sources.map((s) => s.period_number)
  const stuck = day.slots.filter((s) => s.blocked && s.refs.length)

  return (
    <ChangeDialog
      title="여러 수업을 다른 날로 옮기기"
      onClose={onClose}
      onSubmit={day.save}
      disabled={!day.canSave}
      pending={day.saving}
      error={day.error}
      status={plan && <CheckLine {...day.validation} />}
    >
      <Segmented
        options={WHO}
        value={who.kind}
        onChange={(kind) => {
          if (kind === who.kind) return
          const lesson = cell && findCell(opened, cell)
          const id = kind === 'group' ? cell?.group_id : lesson?.teacher_ids[0]
          pickWho({ kind, id: id ?? null })
        }}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field label={teacher ? '선생님' : '반'}>
          <IdSelect
            placeholder={teacher ? '선생님 선택' : '반 선택'}
            value={who.id}
            onChange={(id) => pickWho({ ...who, id })}
            options={
              teacher
                ? opened.teachers.map((t) => ({ value: t.id, label: t.name }))
                : classesOf(opened).map((g) => ({ value: g.id, label: g.code }))
            }
          />
        </Field>
        <Field label="못 하는 날">
          <input
            type="date"
            required
            className={inputClass}
            value={date}
            onChange={(e) => {
              setDate(e.target.value)
              setPeriods(teacher ? null : [])
              restart()
            }}
          />
        </Field>
      </div>

      {who.id && board && (
        <FieldGroup
          label={teacher ? '옮길 수업 (뺄 교시는 눌러서 끄세요)' : '못 하는 교시를 모두 누르세요'}
        >
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
            {day.slots.map(({ period: n, refs, blocked }) => {
              const active = !blocked && chosenPeriods.includes(n)
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={active}
                  disabled={!!blocked}
                  title={blocked ?? undefined}
                  className={cn(
                    'flex h-12 min-w-0 flex-col items-center justify-center rounded-md border px-1 text-[13px] font-medium',
                    active
                      ? 'border-fg bg-fg text-white'
                      : 'border-line-strong text-fg-secondary enabled:hover:bg-subtle disabled:bg-subtle disabled:text-fg-muted',
                  )}
                  onClick={() => {
                    setPeriods(
                      active ? chosenPeriods.filter((p) => p !== n) : [...chosenPeriods, n],
                    )
                    restart()
                  }}
                >
                  {n}교시
                  <span className="max-w-full truncate text-[11px] font-normal">
                    {refs.length
                      ? teacher
                        ? refs.map(code).join('·')
                        : subject(refs[0]!) || '행사'
                      : '없음'}
                  </span>
                </button>
              )
            })}
          </div>
          {day.slots.every((s) => s.blocked) && (
            <p className="text-sm text-fg-muted">이날은 옮길 수 있는 수업이 없어요.</p>
          )}
          {stuck.length > 0 && (
            <p className="text-[13px] text-changed-fg">
              옮길 수 없는 교시: {stuck.map((s) => `${s.period}교시 (${s.blocked})`).join(', ')}
            </p>
          )}
        </FieldGroup>
      )}

      {day.failed ? (
        <p role="alert" className="text-sm text-cancel-fg">
          시간표를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.
        </p>
      ) : (
        sources.length > 0 &&
        (day.loading ? (
          <p className="text-sm text-fg-muted">옮길 수 있는 날을 찾고 있어요…</p>
        ) : !plans.length ? (
          <div className="flex items-center gap-3 text-sm text-fg-secondary">
            {ahead === 1 ? '그 주와 다음 주에는' : `${ahead}주 뒤까지는`} 옮길 수 있는 자리가
            없어요.
            {wider}
          </div>
        ) : (
          <FieldGroup label={`추천 (${ahead === 1 ? '그 주와 다음 주' : `${ahead}주 뒤까지`})`}>
            {plans.map((p) => {
              const key = planKey(p)
              return (
                <label
                  key={key}
                  className="flex cursor-pointer gap-3 rounded-md border border-line-strong px-3 py-2.5 has-checked:border-brand-500 has-checked:bg-brand-50"
                >
                  <input
                    type="radio"
                    name="plan"
                    className="mt-1 accent-brand-500"
                    checked={p === plan}
                    onChange={() => {
                      setChosen(key)
                      day.resetError()
                    }}
                  />
                  <span className="min-w-0 text-sm">
                    <span className="block font-medium">{planTitle(p)}</span>
                    {p.moves.map((m) => (
                      <span
                        key={m.sources[0]!.period_number}
                        className="block text-[13px] text-fg-secondary"
                      >
                        {moveText(m, teacher ? codes : null, subjects)}
                      </span>
                    ))}
                    {p.left.length > 0 && (
                      <span className="block text-[13px] text-changed-fg">
                        옮길 자리가 없어 그대로 남는 수업:{' '}
                        {p.left.map((l) => `${l.period_number}교시 ${name(l)}`).join(', ')}
                      </span>
                    )}
                  </span>
                </label>
              )
            })}
            <div className="flex gap-4">
              {plans.length === count && (
                <button type="button" className={link} onClick={() => setCount(count + STEP)}>
                  다른 추천 더 보기
                </button>
              )}
              {wider}
            </div>
          </FieldGroup>
        ))
      )}
      {plan && (
        <More>
          <MemoInput value={memo} onChange={setMemo} />
        </More>
      )}
    </ChangeDialog>
  )
}

const planTitle = (p: MovePlan) =>
  p.clears
    ? '빈 시간으로 옮기기 (원래 시간이 비어요)'
    : p.moves.every((m) => m.kind === 'swap')
      ? '다른 날 수업과 맞바꾸기'
      : '빈 시간과 맞바꾸기를 섞어 옮기기'

/** 1교시 국어 → 12.31 목 7교시, 2교시 1-2 수학 ↔ 12.30 수 3교시 영어 */
function moveText(
  m: Move,
  codes: ((cells: CellRef[]) => string) | null,
  subjects: (cells: CellRef[]) => string,
) {
  const places = placesOf(m)
  const from = [periodRange(m.sources), codes?.(m.sources), subjects(m.sources)]
  const to = `${shortDate(m.start.date)} ${periodRange(places)}`
  const line = from.filter(Boolean).join(' ')
  return m.kind === 'swap' ? `${line} ↔ ${to} ${subjects(places)}` : `${line} → ${to}`
}
