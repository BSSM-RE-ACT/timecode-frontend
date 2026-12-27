import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router'
import type { BoardCell, BoardRead, CellRef, ChangeRead } from '@timecode/api'
import { Button, cn } from '@timecode/ui'
import { Page } from '../../layout/Page'
import { addDays, dayName, mondayOf, nextSchoolDay } from '../../schedule/dates'
import { query, request } from '../../schedule/http'
import { useLockToggle } from '../../schedule/locks'
import { useBoard, useScheduleMutation } from '../../schedule/queries'
import { showSnackbar } from '../../schedule/snackbarStore'
import { useUndo, useUndoShortcut } from '../../schedule/useUndo'
import { cellTip, findCell, indexBoard, refKey, sameRef } from '../../timetable/board'
import { Select } from '../../timetable/Select'
import { LoadError, Skeleton } from '../../timetable/States'
import { TipLayer } from '../../timetable/TipLayer'
import { classesOf, PERIODS, slotLabel } from '../../timetable/week'
import { markOf, revertible } from './cellChange'
import { CancelDialog } from './CancelDialog'
import { hasLesson } from './changeForm'
import { dateParam } from './dateParam'
import { EditDialog } from './EditDialog'
import { PickBar, type Action } from './PickBar'
import { PopupMenu, type MenuItem } from './PopupMenu'
import { RangeDialog } from './RangeDialog'
import { SubstituteDialog } from './SubstituteDialog'
import { pickOf, useSwapPick, type Pick } from './useSwapPick'

type Open = { kind: 'substitute' | 'cancel' | 'edit'; cell: CellRef } | { kind: 'range' }

/** 전체 시간표에서 수업을 누르고 바꿀 칸을 누른 뒤 저장한다. 나머지 일은 누른 칸 아래 단추로 한다 */
export function TimetablePage() {
  const [params, setParams] = useSearchParams()
  const date = dateParam(params)
  const weekly = params.get('view') === 'week'
  const grade = Number(params.get('grade')) || 0
  const marked = Number(params.get('group')) || null
  const set = (values: Record<string, string | null>) =>
    setParams(
      (prev) => {
        for (const [k, v] of Object.entries(values))
          if (v) prev.set(k, v)
          else prev.delete(k)
        return prev
      },
      { replace: true },
    )

  const week = mondayOf(date)
  const boardQuery = useBoard(date)
  const board = boardQuery.data
  const changeQuery = useQuery({
    queryKey: ['admin', 'changes', week],
    queryFn: () =>
      request<ChangeRead[]>(
        'GET',
        `/api/changes${query({ date_from: week, date_to: addDays(week, 4) })}`,
      ),
  })
  const changes = useMemo(
    () => new Map(changeQuery.data?.map((c) => [c.id, c])),
    [changeQuery.data],
  )
  const index = useMemo(() => board && indexBoard(board), [board])

  const [pick, setPick] = useState<Pick | null>(null)
  const clear = useCallback(() => setPick(null), [])
  const swap = useSwapPick(pick, date, clear)
  const [menu, setMenu] = useState<DOMRect | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  const [open, setOpen] = useState<Open | null>(null)
  const navigate = useNavigate()
  const picker = useRef<HTMLInputElement>(null)

  const picking = !!pick && !open
  useEffect(() => {
    if (!picking) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && clear()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [picking, clear])

  const lock = useLockToggle()
  const history = useUndo()
  useUndoShortcut(history)
  const revert = useScheduleMutation(
    (c: ChangeRead) => request('DELETE', `/api/changes/${c.id}${query({ version: c.version })}`),
    () => {
      showSnackbar('변경을 되돌렸어요', {
        label: '취소',
        run: () => history.undo.mutate(undefined),
      })
      clear()
    },
  )

  /** 고른 수업은 그대로 두고 보는 날만 옮긴다. 다른 주로 가면 바꿀 칸은 다시 고른다 */
  const go = (to: string, view?: 'day' | 'week') => {
    if (mondayOf(to) !== week) setPick((p) => p && { ...p, target: null })
    set({ date: to, ...(view && { view: view === 'week' ? 'week' : null }) })
  }

  const isSource = (ref: CellRef) => swap.sources.some((s) => sameRef(s, ref))
  const onCell = (ref: CellRef) => {
    swap.resetError()
    if (pick && isSource(ref)) return clear()
    if (pick && swap.movable && ref.group_id === pick.cell.group_id)
      return setPick({ ...pick, target: ref })
    setPick(pickOf(ref))
  }

  const actionsFor = (ref: CellRef): Action[] => {
    const cell = swap.board && findCell(swap.board, ref)
    const locking: Action[] = cell
      ? [
          {
            label: cell.locked ? '고정 풀기' : '이 칸 고정',
            more: !cell.locked,
            disabled: lock.ready ? null : '고정 목록을 불러오는 중이에요',
            run: () => {
              lock.toggle.mutate({ date: ref.date, cell })
              clear()
            },
          },
        ]
      : []
    if (cell?.locked) return locking
    const show = (kind: 'substitute' | 'cancel' | 'edit') => () => setOpen({ kind, cell: ref })
    const last = cell && revertible(cell, changes)
    const items: Action[] = cell?.change_ids.length
      ? [
          {
            label: '변경 되돌리기',
            disabled: last ? null : '여러 칸에 걸린 변경이에요. 이력·경고에서 되돌려 주세요',
            run: () => last && revert.mutate(last),
          },
        ]
      : []
    if (hasLesson(cell))
      items.push(
        { label: '결보강', run: show('substitute') },
        { label: '휴강', run: show('cancel') },
        { label: '과목·교실 변경', more: true, run: show('edit') },
      )
    else if (cell?.status !== 'event') items.push({ label: '수업추가', run: show('edit') })
    return [...items, ...locking]
  }

  const others: MenuItem[] = [
    { label: '교사별 결보강', run: () => navigate('/changes/teacher') },
    { label: '여러 반 행사·휴강', run: () => setOpen({ kind: 'range' }) },
    { label: '방과후 변경', run: () => navigate('/changes/afterschool') },
    { label: '휴일·교시표', run: () => navigate('/changes/days') },
    { label: '실행 취소', run: () => history.undo.mutate(undefined) },
    { label: '다시 실행', run: () => history.redo.mutate(undefined) },
  ]

  const classes = board ? classesOf(board) : []
  const grades = [...new Set(classes.flatMap((g) => g.grade ?? []))].sort()
  const rows = classes.filter((g) => !grade || g.grade === grade)
  const days = board?.days.filter((d) => weekly || d.date === date) ?? []
  const label = (ref: CellRef) =>
    `${index?.groupCode(ref.group_id)} ${slotLabel(ref.date, ref.period_number)}`
  /** 고른 수업을 기준으로 칸을 어떻게 보일지 */
  const stateOf = (ref: CellRef): CellState => {
    if (!pick) return {}
    if (isSource(ref)) return { look: 'source' }
    if (!swap.movable) return {}
    if (swap.result?.ok) {
      if (swap.targets.some((t) => sameRef(t, ref))) return { look: 'target' }
      if (swap.pairs.some((p) => sameRef(p.source, ref) || sameRef(p.target, ref)))
        return { look: 'mate' }
    }
    if (ref.group_id !== pick.cell.group_id) return { look: 'dim' }
    const c = swap.check(ref)
    if (!c?.ok) return { look: 'dim', reason: c?.reason }
    const more = 'groups' in c ? c.groups.filter((id) => id !== ref.group_id).length : 0
    return { look: 'open', more }
  }
  const anyChange = days.some((d) =>
    d.cells.some((c) => c.status !== 'normal' && rows.some((g) => g.id === c.group_id)),
  )
  /** 고른 수업을 옮길 수 있는 그날의 칸 수 */
  const openCells = (day: string) =>
    pick && swap.movable
      ? PERIODS.filter(
          (n) => swap.check({ date: day, period_number: n, group_id: pick.cell.group_id })?.ok,
        ).length
      : 0
  const weekDays = [0, 1, 2, 3, 4].map((i) => addDays(week, i))
  const close = () => {
    setOpen(null)
    clear()
  }
  const arrow =
    'flex size-8 items-center justify-center rounded-md border border-line-strong text-fg-secondary hover:bg-subtle'

  const periodHeads = days.flatMap((d) =>
    PERIODS.map((n) => (
      <th
        key={d.date + n}
        scope="col"
        aria-label={slotLabel(d.date, n)}
        className={cn(
          'sticky z-10 border-b border-b-line-strong bg-canvas text-xs font-normal text-fg-secondary',
          weekly ? 'top-8 h-7' : 'top-0 h-9',
          n === 1 && 'border-l border-l-line-strong',
        )}
      >
        {weekly ? n : `${n}교시`}
      </th>
    )),
  )

  return (
    <Page
      title="시간표 변경"
      description="바꿀 수업을 누르세요."
      actions={
        <Button
          type="button"
          size="sm"
          variant="secondary"
          aria-haspopup="menu"
          onClick={(e) => setMenu(e.currentTarget.getBoundingClientRect())}
        >
          다른 작업
        </Button>
      }
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Select
          aria-label="학년"
          value={grade}
          onChange={(e) => {
            clear()
            set({ grade: e.target.value.replace('0', '') })
          }}
        >
          <option value={0}>전체 학년</option>
          {grades.map((g) => (
            <option key={g} value={g}>
              {g}학년
            </option>
          ))}
        </Select>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="relative px-1 text-[15px] font-bold hover:underline"
            title="날짜 고르기"
            onClick={() => picker.current?.showPicker()}
          >
            {Number(date.slice(5, 7))}월
            <input
              ref={picker}
              type="date"
              aria-label="날짜"
              tabIndex={-1}
              className="pointer-events-none absolute bottom-0 left-0 size-px opacity-0"
              value={date}
              onChange={(e) => e.target.value && go(nextSchoolDay(e.target.value))}
            />
          </button>
          <button
            type="button"
            className={arrow}
            aria-label="이전 주"
            onClick={() => go(addDays(date, -7))}
          >
            ‹
          </button>
          <div role="group" aria-label="보는 날" className="flex items-center gap-1">
            {weekDays.map((d) => {
              const count = openCells(d)
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={!weekly && d === date}
                  className={chip(!weekly && d === date)}
                  onClick={() => go(d, 'day')}
                >
                  {dayName(d)} {Number(d.slice(8))}
                  {pick && swap.movable && (
                    <span className="block text-[10px] leading-none font-normal">
                      {count ? `${count}칸` : '없음'}
                    </span>
                  )}
                </button>
              )
            })}
            <button
              type="button"
              aria-pressed={weekly}
              className={cn(chip(weekly), 'max-sm:hidden')}
              onClick={() => go(date, 'week')}
            >
              한 주
            </button>
          </div>
          <button
            type="button"
            className={arrow}
            aria-label="다음 주"
            onClick={() => go(addDays(date, 7))}
          >
            ›
          </button>
        </div>
      </div>

      {boardQuery.isError ? (
        <LoadError error={boardQuery.error} onRetry={() => boardQuery.refetch()} />
      ) : !board || !index ? (
        <Skeleton />
      ) : rows.length === 0 ? (
        <p className="border-y border-line py-16 text-center text-sm text-fg-muted">
          등록된 학급이 없어요. 엑셀 업로드에서 시간표를 먼저 올려 주세요.
        </p>
      ) : (
        <div className="@container max-h-[75vh] overflow-auto border-y border-line-strong">
          <table
            className={cn(
              'w-full table-fixed border-separate border-spacing-0 text-fg',
              weekly ? 'min-w-[1960px]' : 'min-w-[720px]',
            )}
          >
            <colgroup>
              <col className="w-14" />
            </colgroup>
            <thead>
              <tr>
                <th
                  scope="col"
                  rowSpan={weekly ? 2 : 1}
                  className="sticky top-0 left-0 z-20 border-b border-line-strong bg-canvas text-[13px] font-medium text-fg-secondary"
                >
                  반
                </th>
                {(weekly ? days : []).map((d) => (
                  <th
                    key={d.date}
                    scope="colgroup"
                    colSpan={PERIODS.length}
                    className="sticky top-0 z-10 h-8 border-l border-line-strong bg-canvas text-[13px] font-medium"
                  >
                    {dayName(d.date)} {Number(d.date.slice(8))}
                    {d.day_off && <span className="ml-2 font-normal text-fg-muted">수업 없음</span>}
                  </th>
                ))}
                {!weekly && periodHeads}
              </tr>
              {weekly && <tr>{periodHeads}</tr>}
            </thead>
            <tbody>
              {rows.map((g) => (
                <Fragment key={g.id}>
                  <tr>
                    <th
                      scope="row"
                      className={cn(
                        'sticky left-0 z-10 border-b border-line text-[13px] font-medium',
                        g.id === marked ? 'bg-brand-50 text-brand-600' : 'bg-canvas',
                      )}
                    >
                      {g.code}
                    </th>
                    {days.flatMap((d) =>
                      PERIODS.map((n) => {
                        const ref = { date: d.date, period_number: n, group_id: g.id }
                        const cell = findCell(board, ref)
                        const state = stateOf(ref)
                        return (
                          <td
                            key={refKey(ref)}
                            className={cn(
                              'border-b border-line p-0',
                              n === 1 && 'border-l border-l-line-strong',
                            )}
                          >
                            <CellButton
                              board={board}
                              cell={cell}
                              cellRef={ref}
                              changes={changes}
                              tip={
                                state.look
                                  ? state.reason
                                  : cell && cellTip(index, { ...cell, date: d.date }, label(ref))
                              }
                              label={label(ref)}
                              weekly={weekly}
                              dayOff={d.day_off}
                              state={state}
                              onClick={onCell}
                            />
                          </td>
                        )
                      }),
                    )}
                  </tr>
                  {pick?.cell.group_id === g.id && (
                    <tr>
                      <td
                        colSpan={1 + days.length * PERIODS.length}
                        className="border-b border-line-strong bg-brand-50 p-0"
                      >
                        <div className="sticky left-0 w-[100cqw]">
                          <PickBar
                            key={refKey(pick.cell)}
                            pick={pick}
                            swap={swap}
                            actions={actionsFor(pick.cell)}
                            anyHere={days.some((d) => openCells(d.date) > 0)}
                            onChange={(values) => setPick({ ...pick, ...values })}
                            onClose={clear}
                          />
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!weekly && days[0]?.day_off && (
        <p className="text-sm text-fg-secondary">수업이 없는 날이에요.</p>
      )}
      {anyChange && <p className="text-xs text-fg-muted">노란 칸은 바뀐 수업이에요.</p>}

      {menu && <PopupMenu title="다른 작업" anchor={menu} items={others} onClose={closeMenu} />}
      {open && board && (
        <OpenDialog
          key={JSON.stringify(open)}
          open={open}
          board={board}
          date={date}
          onClose={close}
        />
      )}
      <TipLayer />
    </Page>
  )
}

function OpenDialog({
  open,
  board,
  date,
  onClose,
}: {
  open: Open
  board: BoardRead
  date: string
  onClose: () => void
}) {
  // 저장하면 시간표를 새로 읽는데, 그 사이 창이 다른 내용으로 바뀌지 않게 연 때의 것을 쓴다
  const [opened] = useState(board)
  if (open.kind === 'range') return <RangeDialog board={opened} date={date} onClose={onClose} />
  const Dialog = DIALOGS[open.kind]
  return <Dialog board={opened} cell={open.cell} onClose={onClose} />
}

const DIALOGS = {
  substitute: SubstituteDialog,
  cancel: CancelDialog,
  edit: EditDialog,
}
type CellState = {
  look?: 'source' | 'target' | 'mate' | 'open' | 'dim'
  /** 함께 바뀌는 다른 반 수 */
  more?: number
  /** 바꿀 수 없는 이유 */
  reason?: string
}
const TIP = {
  교체: '교체된 수업',
  결보강: '결보강',
  변경: '수업변경',
  교실: '교실 변경',
}
const chip = (on: boolean) =>
  cn(
    'h-9 min-w-11 rounded-md px-2.5 text-[13px] leading-tight font-medium',
    on ? 'bg-fg text-white' : 'text-fg-secondary hover:bg-subtle',
  )

function CellButton({
  board,
  cell,
  cellRef,
  changes,
  tip,
  label,
  weekly,
  dayOff,
  state,
  onClick,
}: {
  board: BoardRead
  cell: BoardCell | undefined
  cellRef: CellRef
  changes: Map<number, ChangeRead>
  tip: string | undefined
  label: string
  weekly: boolean
  dayOff: boolean
  state: CellState
  onClick: (ref: CellRef) => void
}) {
  const { look, more } = state
  const mark = cell && markOf(cell, changes)
  const lesson = hasLesson(cell)
  const subject = board.subjects.find((s) => s.id === cell?.subject_id)?.name ?? ''
  const teachers =
    cell?.teacher_ids.map((id) => board.teachers.find((t) => t.id === id)?.name ?? '?') ?? []
  const kind = mark && mark !== '휴강' && mark !== '행사' ? mark : null
  const text = !cell
    ? ''
    : cell.status === 'event'
      ? (cell.memo ?? '행사')
      : lesson
        ? subject
        : mark === '교체'
          ? '빈 시간'
          : '휴강'
  return (
    <button
      type="button"
      disabled={dayOff}
      data-tip={tip && kind && !look ? `${tip}\n${TIP[kind]}` : tip}
      aria-pressed={look === 'source' || look === 'target'}
      aria-label={`${label} ${text || '빈 칸'} ${lesson ? teachers.join(', ') : ''}${kind ? ` · ${kind}` : ''}${more ? ` · 다른 ${more}반도 함께` : ''}`}
      onClick={() => onClick(cellRef)}
      className={cn(
        'flex w-full flex-col justify-center overflow-hidden text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500',
        weekly ? 'h-14 px-1 text-[11px]' : 'h-16 px-2.5 text-[13px]',
        look === 'source'
          ? 'bg-fg text-white'
          : look === 'target' || look === 'mate'
            ? 'bg-brand-50'
            : mark
              ? 'bg-changed-bg'
              : dayOff
                ? 'bg-subtle'
                : 'hover:bg-subtle',
        mark && look !== 'source' && 'inset-shadow-[2px_0_0_var(--color-changed)]',
        look === 'target' && 'outline-2 -outline-offset-2 outline-brand-500',
        look === 'open' && 'outline-1 -outline-offset-3 outline-brand-500 outline-dashed',
        look === 'dim' && 'opacity-40',
      )}
    >
      <span
        className={cn(
          'w-full truncate font-medium',
          cell && !lesson && look !== 'source' && 'text-changed-fg',
        )}
      >
        {text || (look === 'open' && <span className="text-fg-muted">빈 시간</span>)}
      </span>
      {cell && (lesson || cell.locked) && (
        <span
          className={cn(
            'w-full truncate',
            look !== 'source' && 'text-fg-secondary',
            weekly ? 'text-[10px]' : 'text-xs',
          )}
        >
          {[lesson && teachers.join(', '), cell.locked && '고정'].filter(Boolean).join(' · ')}
        </span>
      )}
      {!!more && <span className="text-[10px] text-brand-600">+{more}반 함께</span>}
    </button>
  )
}
