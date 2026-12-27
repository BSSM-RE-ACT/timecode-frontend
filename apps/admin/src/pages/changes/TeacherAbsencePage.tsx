import { useMemo, useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { blockOf, type BoardRead, type CellRef, type ChangeCreate } from '@timecode/api'
import { Button } from '@timecode/ui'
import { TABS } from '../../layout/nav'
import { Page } from '../../layout/Page'
import { addDays, dayName, mondayOf } from '../../schedule/dates'
import { namesOf } from '../../schedule/names'
import { boardQuery, useBoard } from '../../schedule/queries'
import { UndoButtons } from '../../schedule/UndoButtons'
import { findCell, hasLesson, refKey } from '../../timetable/board'
import { LoadError } from '../../timetable/States'
import { substituteChanges } from './cellChange'
import { CheckLine } from './CheckLine'
import { ChangeDialog, MemoInput } from './ChangeDialog'
import { dateParam } from './dateParam'
import { IdSelect } from './fields'
import { SubstituteList } from './SubstituteList'
import { useSaveChanges } from './useSaveChanges'

const MAX_WEEKS = 4
/** /changes/batch 가 한 번에 받는 수 */
const MAX_CHANGES = 50
type Row = CellRef & { subject_id: number | null; locked: boolean }
type Plan = number | 'cancel'

/** 출장·연수처럼 한 교사가 비울 때, 기간 안의 수업을 모아 대체교사를 정한다 */
export function TeacherAbsencePage() {
  const [params] = useSearchParams()
  const [from, setFrom] = useState(() => dateParam(params))
  const [to, setTo] = useState(from)
  const [teacherId, setTeacher] = useState<number | null>(null)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [plans, setPlans] = useState<Map<string, Plan>>(new Map())
  const [memo, setMemo] = useState('')
  const [picking, setPicking] = useState(false)

  const reset = () => {
    setChecked(new Set())
    setPlans(new Map())
  }

  const first = useBoard(from)
  const weeks: string[] = []
  for (let w = mondayOf(from); w && w <= to && weeks.length < MAX_WEEKS; w = addDays(w, 7))
    weeks.push(w)
  const tooLong = !!to && addDays(mondayOf(from), MAX_WEEKS * 7) <= to
  const boards = useQueries({ queries: weeks.map((w) => boardQuery(w)) })
  const board = useMemo((): BoardRead | undefined => {
    if (!first.data) return undefined
    return { ...first.data, days: boards.flatMap((b) => b.data?.days ?? []) }
  }, [first.data, boards])
  const names = namesOf(board)

  const mine = (board?.days ?? [])
    .filter((d) => d.date >= from && d.date <= to)
    .flatMap((d) => d.cells.map((c) => ({ ...c, date: d.date })))
    .filter((c) => hasLesson(c) && !!teacherId && c.teacher_ids.includes(teacherId))
    .sort((a, b) => a.date.localeCompare(b.date) || a.period_number - b.period_number)
  const rows: Row[] = mine.filter((c) => !blockOf(c.period_number))
  const afterschool = mine.length - rows.length
  const usable = rows.filter((r) => !r.locked)
  const picked = usable.filter((r) => checked.has(refKey(r)))

  const changes = rows.flatMap((r): ChangeCreate[] => {
    const plan = plans.get(refKey(r))
    if (!plan || !teacherId) return []
    const { date, period_number, group_id } = r
    const ref = { date, period_number, group_id }
    return plan === 'cancel'
      ? [{ ...ref, scope: 'group', type: 'cancel' }]
      : substituteChanges([ref], teacherId, plan)
  })
  const save = useSaveChanges(changes, memo, `결보강 ${changes.length}건을 저장했어요`, () => {
    reset()
    setMemo('')
  })

  const assign = (plan: Plan | null) => {
    setPlans((prev) => {
      const next = new Map(prev)
      for (const r of picked)
        if (plan) next.set(refKey(r), plan)
        else next.delete(refKey(r))
      return next
    })
    setChecked(new Set())
  }
  const toggle = (key: string) =>
    setChecked((prev) => {
      const next = new Set(prev)
      if (!next.delete(key)) next.add(key)
      return next
    })

  const failed = boards.find((b) => b.isError)
  const loading = boards.some((b) => b.isPending)
  const dateClass =
    'h-9 rounded-md border border-line-strong bg-canvas px-2 text-[13px] font-medium text-fg'
  const note = (text: string) => (
    <p className="border-y border-line py-16 text-center text-sm text-fg-muted">{text}</p>
  )

  return (
    <Page
      title="시간표 변경"
      description="자리를 비우는 교사의 수업을 모아 대체교사를 정해요."
      tabs={TABS.changes}
      actions={<UndoButtons />}
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-y border-line py-3 text-[13px] text-fg-muted">
        <div className="flex items-center gap-2">
          기간
          <input
            type="date"
            aria-label="시작일"
            className={dateClass}
            value={from}
            onChange={(e) => {
              if (!e.target.value) return
              reset()
              setFrom(e.target.value)
              if (to < e.target.value) setTo(e.target.value)
            }}
          />
          ~
          <input
            type="date"
            aria-label="종료일"
            className={dateClass}
            min={from}
            value={to}
            onChange={(e) => {
              if (!e.target.value) return
              reset()
              setTo(e.target.value < from ? from : e.target.value)
            }}
          />
        </div>
        <label className="flex items-center gap-2 [&_select]:h-9 [&_select]:w-40">
          교사
          <IdSelect
            placeholder="교사 선택"
            value={teacherId}
            onChange={(id) => {
              reset()
              setTeacher(id)
            }}
            options={[...(board?.teachers ?? [])]
              .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
              .map((t) => ({ value: t.id, label: t.name }))}
          />
        </label>
      </div>
      {tooLong && <p className="text-sm text-changed-fg">한 번에 {MAX_WEEKS}주까지만 보여 줘요.</p>}

      {failed ? (
        <LoadError error={failed.error} onRetry={() => boards.forEach((b) => b.refetch())} />
      ) : !teacherId ? (
        note('자리를 비우는 교사를 골라 주세요.')
      ) : loading ? (
        note('불러오는 중…')
      ) : rows.length === 0 ? (
        note('이 기간에는 정규 수업이 없어요.')
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={!picked.length}
              onClick={() => setPicking(true)}
            >
              대체교사 찾기
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!picked.length}
              onClick={() => assign('cancel')}
            >
              휴강으로
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!picked.some((r) => plans.has(refKey(r)))}
              onClick={() => assign(null)}
            >
              대체교사 지우기
            </Button>
            <span className="text-[13px] text-fg-muted">{picked.length}개 고름</span>
          </div>
          <div className="overflow-x-auto border-y border-line-strong">
            <table className="w-full min-w-[560px] text-left text-sm text-fg">
              <thead className="text-[13px] text-fg-muted">
                <tr>
                  <th className="w-10 py-2.5 pl-2">
                    <input
                      type="checkbox"
                      aria-label="모두 고르기"
                      className="accent-brand-500"
                      checked={usable.length > 0 && picked.length === usable.length}
                      onChange={(e) =>
                        setChecked(new Set(e.target.checked ? usable.map(refKey) : []))
                      }
                    />
                  </th>
                  {['일자', '요일', '교시', '반', '과목', '대체교사'].map((h) => (
                    <th key={h} scope="col" className="py-2.5 font-normal">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const key = refKey(r)
                  const plan = plans.get(key)
                  return (
                    <tr key={key} className="border-t border-line">
                      <td className="py-2.5 pl-2">
                        <input
                          type="checkbox"
                          aria-label={`${r.date} ${r.period_number}교시`}
                          className="accent-brand-500"
                          disabled={r.locked}
                          checked={checked.has(key)}
                          onChange={() => toggle(key)}
                        />
                      </td>
                      <td className="font-mono text-[13px]">{r.date}</td>
                      <td>{dayName(r.date)}</td>
                      <td>{r.period_number}교시</td>
                      <td>{names.group(r.group_id)}</td>
                      <td>{names.subject(r.subject_id)}</td>
                      <td className={plan ? 'font-medium' : 'text-fg-muted'}>
                        {r.locked
                          ? '고정된 칸'
                          : !plan
                            ? '-'
                            : plan === 'cancel'
                              ? '휴강'
                              : names.teacher(plan)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {afterschool > 0 && (
            <p className="text-[13px] text-fg-muted">
              방과후 수업도 있어요. 방과후 탭에서 따로 바꿔 주세요.
            </p>
          )}
          <div className="flex max-w-xl flex-col gap-4">
            <MemoInput label="결보강 사유" value={memo} onChange={setMemo} />
            {save.ready && <CheckLine {...save.validation} />}
            {changes.length > MAX_CHANGES && (
              <p className="text-sm text-cancel-fg">
                한 번에 {MAX_CHANGES}건까지 저장할 수 있어요. 기간을 나눠 주세요.
              </p>
            )}
            {save.error && (
              <p role="alert" className="text-sm text-cancel-fg">
                {save.error}
              </p>
            )}
            <div>
              <Button
                type="button"
                disabled={save.disabled || save.pending || changes.length > MAX_CHANGES}
                onClick={save.run}
              >
                {save.pending ? '저장 중…' : '저장'}
              </Button>
            </div>
          </div>
        </>
      )}

      {picking && board && (
        <PickDialog
          board={board}
          rows={picked}
          onPick={(id) => {
            assign(id)
            setPicking(false)
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </Page>
  )
}

function PickDialog({
  board,
  rows,
  onPick,
  onClose,
}: {
  board: BoardRead
  rows: Row[]
  onPick: (id: number) => void
  onClose: () => void
}) {
  const [value, setValue] = useState<number | null>(null)
  return (
    <ChangeDialog
      title={`대체교사 찾기 · ${rows.length}시간`}
      submitLabel="적용"
      disabled={!value}
      onSubmit={() => value && onPick(value)}
      onClose={onClose}
    >
      <SubstituteList
        slots={rows}
        lessons={rows.map((r) => findCell(board, r)!)}
        board={board}
        value={value}
        onChange={setValue}
      />
    </ChangeDialog>
  )
}
