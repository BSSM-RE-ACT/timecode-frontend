import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { BoardRead, CellRef } from '@timecode/api'
import { AlertBanner, cn } from '@timecode/ui'
import { TABS } from '../layout/nav'
import { Page } from '../layout/Page'
import { dayName } from '../schedule/dates'
import { useBoard } from '../schedule/queries'
import { cellTip, findCell, hasLesson, indexBoard, refKey, sameRef, type BoardIndex } from './board'
import { Select } from './Select'
import { changedTargets, printUrl, type SheetTarget } from './sheet'
import { LoadError, Skeleton } from './States'
import { findCandidates, whyNotMovable, type Candidate } from './swap'
import { SwapPanel } from './SwapPanel'
import { TipLayer } from './TipLayer'
import { useSaveSwap } from './useSaveSwap'
import { useSwapDraft, type SwapDraft } from './useSwapDraft'
import { useWeek } from './useWeek'
import { classesOf, PERIODS, slotLabel } from './week'
import { WeekNav } from './WeekNav'

/** 교체 도우미: 칸을 고르면 바꿀 수 있는 시간을 찾아 준다 (TCF-32) */
export function SwapHelperPage() {
  const [week, setWeek] = useWeek()
  const [picked, setPicked] = useState<number | null>(null)
  const [saved, setSaved] = useState<SheetTarget[] | null>(null)
  const query = useBoard(week)
  const board = query.data
  const groupId = picked ?? (board && classesOf(board)[0]?.id)
  const draft = useSwapDraft(board)
  const save = useSaveSwap(draft, (result) => setSaved(result && changedTargets(result.changes)))

  const reset = () => {
    draft.clear()
    setSaved(null)
  }

  return (
    <Page
      title="교체 도우미"
      description="바꿀 수업을 고르면 교사·교실이 겹치지 않는 시간을 찾아 줘요."
      tabs={TABS.timetable}
      actions={
        <>
          {groupId !== undefined && (
            <Link
              to={printUrl(week, [{ kind: 'group', id: groupId }])}
              className="flex h-8 items-center rounded-md border border-line-strong px-2.5 text-[13px] font-medium text-fg hover:bg-subtle"
            >
              인쇄
            </Link>
          )}
          <WeekNav
            week={week}
            onChange={(w) => {
              reset()
              setWeek(w)
            }}
          />
        </>
      }
    >
      {query.isError ? (
        <LoadError error={query.error} onRetry={() => query.refetch()} />
      ) : !board ? (
        <Skeleton />
      ) : groupId === undefined ? (
        <p className="border-y border-line py-16 text-center text-sm text-fg-muted">
          등록된 학급이 없어요. 엑셀 업로드에서 시간표를 먼저 올려 주세요.
        </p>
      ) : (
        <div className="flex flex-col gap-5">
          <label className="flex items-center gap-2 text-[13px] text-fg-muted">
            학급
            <Select
              value={groupId}
              onChange={(e) => {
                reset()
                setPicked(Number(e.target.value))
              }}
            >
              {classesOf(board).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </label>

          {saved && !draft.source ? (
            <AlertBanner
              tone="success"
              label="저장"
              action={
                <Link to={printUrl(week, saved)} className="hover:underline">
                  바뀐 시간표 인쇄
                </Link>
              }
            >
              교체를 저장했어요. 바뀐 학급·교사 시간표를 인쇄할 수 있어요.
            </AlertBanner>
          ) : (
            <SwapPanel
              key={draft.pairId}
              board={board}
              draft={draft}
              saving={save.pending}
              saveError={save.error}
              onSave={save.run}
            />
          )}

          <div className="grid gap-8 xl:grid-cols-[1fr_300px]">
            <ClassGrid board={board} groupId={groupId} draft={draft} />
            <CandidateList board={board} draft={draft} />
          </div>
        </div>
      )}
      <TipLayer />
    </Page>
  )
}

function ClassGrid({
  board,
  groupId,
  draft,
}: {
  board: BoardRead
  groupId: number
  draft: SwapDraft
}) {
  const { source, target, checks } = draft
  const shown = draft.preview ?? board
  const index = useMemo(() => indexBoard(shown), [shown])

  const onCell = (ref: CellRef) => {
    if (sameRef(ref, source)) draft.clear()
    else if (source) draft.place(ref)
    else {
      const blocked = whyNotMovable(findCell(board, ref))
      if (blocked) draft.fail(blocked)
      else draft.pick(ref)
    }
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] table-fixed border-separate border-spacing-1">
        <colgroup>
          <col className="w-9" />
        </colgroup>
        <thead>
          <tr className="text-[13px] text-fg-secondary">
            <th aria-label="교시" />
            {shown.days.map((d) => (
              <th key={d.date} scope="col" className="pb-1 font-medium">
                {dayName(d.date)}{' '}
                <span className="font-mono text-[11px] font-normal text-fg-muted">
                  {Number(d.date.slice(8))}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PERIODS.map((n) => (
            <tr key={n}>
              <th scope="row" className="font-mono text-[13px] font-normal text-fg-muted">
                {n}
              </th>
              {shown.days.map((d) => {
                const ref = { date: d.date, period_number: n, group_id: groupId }
                const cell = findCell(shown, ref)
                const check = checks?.get(refKey(ref))
                const slot = slotLabel(d.date, n)
                const chosen = sameRef(ref, source) || sameRef(ref, target)
                const blocked = !chosen && check && !check.ok ? check.reason : null
                const tip = blocked
                  ? `${slot} · 바꿀 수 없음\n${blocked}`
                  : cell && cellTip(index, { ...cell, date: d.date }, slot)
                return (
                  <td key={d.date} className="p-0">
                    <button
                      type="button"
                      data-tip={tip}
                      aria-label={`${slot} ${cell ? index.lessonText(hasLesson(cell) ? cell : null) : '빈 칸'}${check?.ok ? ', 바꿀 수 있음' : blocked ? `, ${blocked}` : ''}`}
                      aria-pressed={chosen}
                      onClick={() => onCell(ref)}
                      className={cn(
                        'flex h-[62px] w-full flex-col justify-center rounded-cell px-2.5 text-center',
                        cell && cell.status !== 'normal'
                          ? 'bg-changed-bg inset-shadow-[2px_0_0_var(--color-changed)]'
                          : 'bg-subtle',
                        chosen && 'outline-2 outline-brand-500',
                        !chosen &&
                          check?.ok &&
                          'outline-1 outline-brand-500 outline-dashed hover:bg-brand-50',
                        blocked && 'opacity-40',
                      )}
                    >
                      <CellBody cell={cell} index={index} />
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CellBody({ cell, index }: { cell: ReturnType<typeof findCell>; index: BoardIndex }) {
  if (!cell) return null
  if (cell.status === 'event')
    return <span className="truncate text-sm text-fg-secondary">{cell.memo ?? '행사'}</span>
  const off = cell.status === 'cancelled'
  return (
    <>
      <span
        className={cn(
          'truncate text-sm font-medium',
          off ? 'text-fg-muted line-through' : 'text-fg',
        )}
      >
        {index.subjectName(cell.subject_id)}
      </span>
      <span className="truncate text-xs text-fg-secondary">
        {off ? '휴강' : cell.teacher_ids.map(index.teacherName).join(', ')}
        {cell.locked && ' · 고정'}
      </span>
    </>
  )
}

function CandidateList({ board, draft }: { board: BoardRead; draft: SwapDraft }) {
  const { index, source, target, steps, checks } = draft
  const candidates = useMemo(
    () => (source && checks ? findCandidates(board, source, checks) : []),
    [board, source, checks],
  )
  const chains = draft.candidates.data?.chains ?? []
  if (!index || !source)
    return (
      <p className="text-sm text-fg-muted">
        시간표에서 바꿀 수업을 누르면 가능한 시간이 여기에 나와요.
      </p>
    )

  const direct = (c: Candidate) => steps?.length === 1 && sameRef(c.target, target)
  const slot = (ref: CellRef) => slotLabel(ref.date, ref.period_number)

  const group = (title: string, list: Candidate[]) =>
    list.length > 0 && (
      <section className="flex flex-col gap-1">
        <h3 className="text-xs text-fg-muted">
          {title} <span className="font-mono">{list.length}</span>
        </h3>
        <ul className="border-t border-line">
          {list.map((c) => (
            <li key={refKey(c.target)} className="border-b border-line">
              <button
                type="button"
                aria-pressed={direct(c)}
                onClick={() => draft.place(c.target)}
                className={cn(
                  'flex w-full items-baseline gap-3 px-2 py-2 text-left text-sm hover:bg-subtle',
                  direct(c) && 'bg-brand-50 font-medium',
                )}
              >
                <span className="w-14 shrink-0 text-fg">{slot(c.target)}</span>
                <span className="min-w-0 truncate text-fg-secondary">
                  {c.kind === 'swap'
                    ? index.lessonText(findCell(board, c.target) ?? null)
                    : '빈 칸으로 이동'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    )

  return (
    <aside className="flex max-h-[520px] flex-col gap-5 overflow-y-auto">
      <h2 className="text-[17px] leading-[1.4] font-bold tracking-[-0.01em] text-fg">
        바꿀 수 있는 시간
      </h2>
      {draft.candidates.isError && (
        <p role="alert" className="text-sm text-cancel-fg">
          서버에서 확인하지 못해 화면에 보이는 시간표만으로 찾았어요.
        </p>
      )}
      {candidates.length === 0 && (
        <p className="text-sm text-fg-secondary">
          {draft.candidates.isPending
            ? '바꿀 수 있는 시간을 찾고 있어요…'
            : '이번 주에는 바로 바꿀 수 있는 시간이 없어요. 흐린 칸에 마우스를 올리면 이유가 나와요.'}
        </p>
      )}
      {group(
        '같은 날',
        candidates.filter((c) => c.sameDay),
      )}
      {group(
        '다른 날',
        candidates.filter((c) => !c.sameDay),
      )}
      {chains.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="text-xs text-fg-muted">
            다른 수업을 먼저 옮기면 <span className="font-mono">{chains.length}</span>
          </h3>
          <ul className="border-t border-line">
            {chains.map((c) => {
              const [first, last] = [c.steps[0]!, c.steps.at(-1)!]
              const picked = steps === c.steps
              return (
                <li
                  key={refKey(first.target) + refKey(last.target)}
                  className="border-b border-line"
                >
                  <button
                    type="button"
                    aria-pressed={picked}
                    onClick={() => draft.placeChain(c.steps)}
                    className={cn(
                      'flex w-full items-baseline gap-3 px-2 py-2 text-left text-sm hover:bg-subtle',
                      picked && 'bg-brand-50 font-medium',
                    )}
                  >
                    <span className="w-14 shrink-0 text-fg">{slot(last.target)}</span>
                    <span className="min-w-0 text-fg-secondary">
                      {index.lessonText(findCell(board, first.source) ?? null)} {slot(first.target)}
                      로 먼저
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </aside>
  )
}
