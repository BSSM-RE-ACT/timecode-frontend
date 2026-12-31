import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router'
import type { BoardCell, BoardRead, CellRef, ChangeRead } from '@timecode/api'
import { Button, cn } from '@timecode/ui'
import { Page } from '../../layout/Page'
import { addDays, dayName, mondayOf, nextSchoolDay, today } from '../../schedule/dates'
import { query, request } from '../../schedule/http'
import { useLockToggle } from '../../schedule/locks'
import { useBoard, useScheduleMutation } from '../../schedule/queries'
import { showSnackbar } from '../../schedule/snackbarStore'
import { useUndo, useUndoShortcut } from '../../schedule/useUndo'
import { cellTip, findCell, findDay, indexBoard, refKey, sameRef } from '../../timetable/board'
import { Select } from '../../timetable/Select'
import { LoadError, Skeleton } from '../../timetable/States'
import { TipLayer } from '../../timetable/TipLayer'
import { classesOf, PERIODS, slotLabel } from '../../timetable/week'
import { changedDates, changedSince, lessonsAt, markOf, revertible } from './cellChange'
import { CancelDialog } from './CancelDialog'
import { hasLesson } from './changeForm'
import { dateParam } from './dateParam'
import { EditDialog } from './EditDialog'
import { LOOK, type Look } from './look'
import { MoveDayDialog } from './MoveDayDialog'
import { optionCrossesLunch } from './options'
import { Legend, PickBar, type Action } from './PickBar'
import { PopupMenu, type MenuItem } from './PopupMenu'
import { RangeDialog } from './RangeDialog'
import { RoomDialog } from './RoomDialog'
import { SubstituteDialog } from './SubstituteDialog'
import { pickOf, useSwapPick, type Pick } from './useSwapPick'

type Open =
  | { kind: 'substitute' | 'cancel' | 'room' | 'edit'; cell: CellRef }
  | { kind: 'range' }
  | { kind: 'moveDay'; cell?: CellRef }

/** 전체 시간표에서 수업을 누르고 바꿀 칸을 누른 뒤 저장한다. 나머지 일은 누른 칸 아래 단추로 한다 */
export function TimetablePage() {
  const [params, setParams] = useSearchParams()
  const date = dateParam(params)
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
  const index = useMemo(() => board && indexBoard(board), [board])

  const [pick, setPick] = useState<Pick | null>(null)
  const clear = () => setPick(null)
  const swap = useSwapPick(pick, clear, () => setPick((p) => p && { ...p, target: null }))
  const [open, setOpen] = useState<Open | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // 다른 곳에서 먼저 바꿔 고른 칸의 수업이 달라졌으면, 모르고 다른 수업을 옮기지 않게 선택을 푼다.
  // 창이 열려 있으면 연 때의 수업을 쓰고, 닫을 때 선택도 풀린다
  const changed = pick && !open && swap.board ? changedSince(swap.board, pick.seen) : null
  if (pick && changed?.has(refKey(pick.cell))) {
    setPick(null)
    setNotice('고른 수업이 그 사이 다른 곳에서 바뀌었어요. 수업을 다시 골라 주세요.')
  } else if (pick?.target && changed?.size) {
    setPick({ ...pick, target: null })
    setNotice('바꿀 수업이 그 사이 다른 곳에서 바뀌었어요. 칸을 다시 골라 주세요.')
  }

  /** 화면에 보이는 모든 주의 변경. 칸이 교체인지 휴강인지, 그 칸만 되돌릴 수 있는지 안다 */
  const [from, to] = pick ? [swap.weeks[0]!, swap.weeks.at(-1)!] : [week, week]
  const changeQuery = useQuery({
    queryKey: ['admin', 'changes', from, to],
    queryFn: () =>
      request<ChangeRead[]>(
        'GET',
        `/api/changes${query({ date_from: from, date_to: addDays(to, 4) })}`,
      ),
    placeholderData: keepPreviousData,
  })
  const changes = useMemo(
    () => new Map(changeQuery.data?.map((c) => [c.id, c])),
    [changeQuery.data],
  )
  const [menu, setMenu] = useState<DOMRect | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  const navigate = useNavigate()
  const picker = useRef<HTMLInputElement>(null)

  const picking = !!pick && !open
  useEffect(() => {
    if (!picking) return
    const onKey = (e: KeyboardEvent) =>
      e.key === 'Escape' && setPick((p) => (p?.target ? { ...p, target: null } : null))
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [picking])

  // 누르면 표가 통째로 바뀌므로, 고른 칸이 화면에 보이게 하고 키보드 위치도 그 칸에 둔다
  const table = useRef<HTMLDivElement>(null)
  const last = useRef<CellRef | null>(null)
  const [pickedCell, pickedTarget] = [pick?.cell, pick?.target]
  useEffect(() => {
    const at = pickedTarget ?? pickedCell ?? last.current
    last.current = pickedCell ?? null
    const el = at && table.current?.querySelector<HTMLElement>(`[data-cell="${refKey(at)}"]`)
    if (!el) return
    el.focus({ preventScroll: true })
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [pickedCell, pickedTarget])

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

  const go = (to: string) => {
    setNotice(null)
    set({ date: to })
  }

  const isSource = (ref: CellRef) => swap.sources.some((s) => sameRef(s, ref))
  const onCell = (ref: CellRef) => {
    swap.resetError()
    setNotice(null)
    if (pick && isSource(ref)) return pick.target ? setPick({ ...pick, target: null }) : clear()
    if (pick && swap.movable) return chooseTarget(pick, ref)
    const shown = pick ? swap.board : board
    if (shown) setPick(pickOf(shown, ref))
  }
  const chooseTarget = (from: Pick, target: CellRef) => {
    const o = swap.options?.get(refKey(target))
    const moved = o?.ok ? o.pairs.flatMap((p) => [p.source, p.target]) : []
    const seen = swap.board ? lessonsAt(swap.board, [from.cell, target, ...moved]) : from.seen
    setPick({ ...from, target, seen })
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
    const show = (kind: 'substitute' | 'cancel' | 'room' | 'edit') => () =>
      setOpen({ kind, cell: ref })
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
        { label: '교실 변경', run: show('room') },
        { label: '과목·교사 변경', more: true, run: show('edit') },
        {
          label: '여러 수업 옮기기',
          more: true,
          run: () => setOpen({ kind: 'moveDay', cell: ref }),
        },
      )
    else if (cell?.status !== 'event') items.push({ label: '수업추가', run: show('edit') })
    return [...items, ...locking]
  }

  const others: MenuItem[] = [
    { label: '여러 수업 다른 날로', run: () => setOpen({ kind: 'moveDay', cell: pick?.cell }) },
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
  /** 평소에는 그날의 모든 반, 수업을 고르면 그 반의 여러 주 */
  const columns: Column[] = !pick
    ? rows.map((g, i) => ({
        key: String(g.id),
        lastOfGrade: i < rows.length - 1 && rows[i + 1]!.grade !== g.grade,
        head: g.code,
        date,
        group: g.id,
        dayOff: !!board?.days.find((d) => d.date === date)?.day_off,
      }))
    : swap.days.map((d) => ({
        key: d.date,
        head: `${dayName(d.date)} ${Number(d.date.slice(8))}`,
        date: d.date,
        group: pick.cell.group_id,
        dayOff: d.day_off,
      }))
  /** 한 표에 한 주씩. 평소에는 그날 하나뿐이다 */
  const tables = [...new Set(columns.map((c) => mondayOf(c.date)))].map((w) =>
    columns.filter((c) => mondayOf(c.date) === w),
  )
  /** 바꿀 칸을 고르면 저장한 뒤의 모습을 미리 보여 준다 */
  const picked = pick && swap.board && findCell(swap.board, pick.cell)
  const pickedMark = picked && markOf(picked, changes)
  const grid = pick ? (swap.preview?.board ?? swap.board) : board
  const label = (ref: CellRef) =>
    `${index?.groupCode(ref.group_id)} ${slotLabel(ref.date, ref.period_number)}`
  /** 고른 수업을 기준으로 칸을 어떻게 보일지 */
  const stateOf = (ref: CellRef): CellState => {
    if (!pick) return {}
    const from = swap.preview?.from.get(refKey(ref))
    if (from) {
      const day =
        from.date === ref.date ? '' : `${dayName(from.date)} ${Number(from.date.slice(8))}일 `
      const note = `${day}${from.period_number}교시에서`
      const empty = !hasLesson(grid && findCell(grid, ref))
      return { look: isSource(from) ? 'source' : 'moved', note: empty ? undefined : note }
    }
    if (isSource(ref)) return { look: 'source' }
    if (!swap.movable) return {}
    // 미리 보는 동안에는 바뀐 칸만 눈에 띄게 하고, 다른 칸은 눌러서 바로 바꿔 볼 수 있게만 둔다
    if (swap.preview) return {}
    const o = swap.options?.get(refKey(ref))
    if (!o?.ok) return { look: 'dim', reason: o?.reason }
    const mates = new Set(o.pairs.map((p) => p.source.group_id)).size - 1
    const lunch = optionCrossesLunch(o, swap.sources)
    const moving = o.kind === 'chain' ? '세 수업' : mates > 0 ? `+${mates}반` : ''
    return {
      look: o.kind === 'swap' || o.kind === 'move' ? 'open' : 'wide',
      note: lunch
        ? moving
          ? `${moving} · 점심 걸침`
          : '점심에 걸쳐요'
        : moving && `${moving} ${o.kind === 'chain' ? '이동' : '함께'}`,
    }
  }
  /** 미리 보기에서 자리가 바뀐 칸은 노랗지 않으니 세지 않는다 */
  const anyChange = columns.some(
    (l) =>
      !!grid &&
      !!findDay(grid, l.date)?.cells.some(
        (c) =>
          c.group_id === l.group &&
          c.status !== 'normal' &&
          !swap.preview?.from.has(refKey({ ...c, date: l.date })),
      ),
  )
  const weekDays = [0, 1, 2, 3, 4].map((i) => addDays(week, i))
  const changedDays = board ? changedDates(board, rows) : []
  const close = () => {
    setOpen(null)
    clear()
  }
  const arrow =
    'flex size-8 items-center justify-center rounded-md border border-line-strong text-fg-secondary hover:bg-subtle'

  return (
    <Page
      title="시간표 변경"
      description={
        !pick
          ? '바꾸거나 휴강·결보강할 수업을 누르세요.'
          : !swap.movable
            ? '이 칸에서 할 일을 고르거나 다른 수업을 누르세요.'
            : swap.option
              ? '바뀐 뒤 모습이에요. 맞으면 저장, 아니면 다른 칸을 누르세요.'
              : '어디로 옮길까요? 추천을 누르거나 표에서 칸을 누르세요.'
      }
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
      {pick ? (
        <PickBar
          key={refKey(pick.cell)}
          pick={pick}
          swap={swap}
          cancelled={pickedMark === '휴강'}
          actions={actionsFor(pick.cell)}
          notice={notice}
          onTarget={onCell}
          onChange={(values) => setPick({ ...pick, ...values })}
          onClose={clear}
        />
      ) : (
        <div className="flex min-h-20 flex-wrap items-center gap-x-4 gap-y-3">
          <Select
            aria-label="학년"
            value={grade}
            onChange={(e) => set({ grade: e.target.value.replace('0', '') })}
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
              className="relative px-1 text-[15px] whitespace-nowrap font-bold hover:underline"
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
              {weekDays.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={d === date}
                  className={cn('relative', chip(d === date))}
                  onClick={() => go(d)}
                >
                  {dayName(d)} {Number(d.slice(8))}
                  {d === today() && <span className="block text-[10px] leading-none">오늘</span>}
                  {changedDays.includes(d) && (
                    <span className="absolute top-1 right-1 size-1.5 rounded-full bg-changed">
                      <span className="sr-only">바뀐 수업 있음</span>
                    </span>
                  )}
                </button>
              ))}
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
      )}

      {!pick && notice && (
        <p role="alert" className="text-[13px] text-cancel-fg">
          {notice}
        </p>
      )}

      {pick && swap.movable && !swap.loading && (
        <Legend counts={swap.counts} preview={!!swap.preview} />
      )}

      {boardQuery.isError ? (
        <LoadError error={boardQuery.error} onRetry={() => boardQuery.refetch()} />
      ) : !board || !index || !grid ? (
        <Skeleton />
      ) : rows.length === 0 ? (
        <p className="border-y border-line py-16 text-center text-sm text-fg-muted">
          등록된 학급이 없어요. 엑셀 업로드에서 시간표를 먼저 올려 주세요.
        </p>
      ) : (
        <div
          ref={table}
          className={cn(
            'grid gap-x-6 gap-y-5',
            pick && 'grid-cols-[repeat(auto-fit,minmax(min(100%,520px),1fr))]',
          )}
        >
          {tables.map((cols) => {
            const name = pick ? weekName(cols[0]!.date) : undefined
            return (
              <section key={cols[0]!.key} className="min-w-0">
                {name && (
                  <h2 className="pb-1.5 text-[13px] font-medium text-fg-secondary">{name}</h2>
                )}
                <div className="overflow-x-auto border-y border-line-strong">
                  <table
                    aria-label={name}
                    className="w-full table-fixed border-separate border-spacing-0 text-fg"
                    style={{ minWidth: 48 + cols.length * 84 }}
                  >
                    <colgroup>
                      <col className="w-12" />
                    </colgroup>
                    <thead>
                      <tr>
                        <th
                          scope="col"
                          className="sticky left-0 z-20 border-r border-b border-line-strong bg-canvas text-xs font-normal text-fg-secondary"
                        >
                          교시
                        </th>
                        {cols.map((c) => (
                          <th
                            key={c.key}
                            scope="col"
                            className={cn(
                              'h-9 border-r border-b border-line border-b-line-strong text-[13px] font-medium last:border-r-0',
                              pick ? 'border-r-line-strong' : c.lastOfGrade && 'border-r-fg-muted',
                              !pick && c.group === marked
                                ? 'bg-brand-50 text-brand-600'
                                : 'bg-canvas',
                            )}
                          >
                            {c.head}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {PERIODS.map((n) => (
                        <tr key={n}>
                          <th
                            scope="row"
                            className="sticky left-0 z-10 border-r border-b border-r-line-strong border-b-line bg-canvas font-mono text-[13px] font-medium text-fg-secondary"
                          >
                            {n}
                            <span className="sr-only">교시</span>
                          </th>
                          {cols.map((c) => {
                            const ref = { date: c.date, period_number: n, group_id: c.group }
                            const cell = findCell(grid, ref)
                            const state = stateOf(ref)
                            return (
                              <td
                                key={c.key}
                                className={cn(
                                  'border-r border-b border-line last:border-r-0',
                                  pick
                                    ? 'border-r-line-strong'
                                    : c.lastOfGrade && 'border-r-fg-muted',
                                  pick ? 'p-0.5' : 'p-0',
                                )}
                              >
                                <CellButton
                                  board={grid}
                                  cell={cell}
                                  cellRef={ref}
                                  changes={changes}
                                  tip={
                                    state.look
                                      ? state.reason
                                      : cell &&
                                        cellTip(index, { ...cell, date: c.date }, label(ref))
                                  }
                                  label={label(ref)}
                                  small={!!pick}
                                  dayOff={c.dayOff}
                                  state={state}
                                  onClick={onCell}
                                />
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )
          })}
        </div>
      )}
      {pick && swap.failed && (
        <p role="alert" className="text-sm text-cancel-fg">
          일부 주의 시간표를 불러오지 못했어요.
        </p>
      )}
      {pick && swap.movable && pick.ahead < MAX_AHEAD && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="self-start"
          onClick={() => setPick({ ...pick, ahead: pick.ahead + 1 })}
        >
          한 주 더 보기
        </Button>
      )}
      {!pick && columns[0]?.dayOff && (
        <p className="text-sm text-fg-secondary">수업이 없는 날이에요.</p>
      )}
      {anyChange && <p className="text-xs text-fg-muted">노란 칸은 바뀐 수업이에요.</p>}
      {!pick && !anyChange && changedDays.length > 0 && (
        <p className="text-[13px] text-fg-secondary">
          이날은 바뀐 수업이 없어요. 이 주에 바뀐 날:{' '}
          {changedDays.map((d) => (
            <button
              key={d}
              type="button"
              className="mr-2 font-medium text-fg underline underline-offset-2"
              onClick={() => go(d)}
            >
              {dayName(d)} {Number(d.slice(8))}
            </button>
          ))}
        </p>
      )}

      {menu && <PopupMenu title="다른 작업" anchor={menu} items={others} onClose={closeMenu} />}
      {open && (pick ? swap.board : board) && (
        <OpenDialog
          key={JSON.stringify(open)}
          open={open}
          board={(pick ? swap.board : board)!}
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
  if (open.kind === 'moveDay')
    return <MoveDayDialog board={opened} cell={open.cell} date={date} onClose={onClose} />
  const Dialog = DIALOGS[open.kind]
  return <Dialog board={opened} cell={open.cell} onClose={onClose} />
}

const DIALOGS = {
  substitute: SubstituteDialog,
  cancel: CancelDialog,
  room: RoomDialog,
  edit: EditDialog,
}
type Column = {
  key: string
  head: string
  date: string
  group: number
  dayOff: boolean
  lastOfGrade?: boolean
}
/** 고른 수업의 주 뒤로 볼 수 있는 가장 많은 주 */
const MAX_AHEAD = 4

/** 이번 주, 다음 주, 12월 14일 주 */
function weekName(date: string) {
  const week = mondayOf(date)
  const now = mondayOf(today())
  if (week === now) return '이번 주'
  if (week === addDays(now, 7)) return '다음 주'
  return `${Number(week.slice(5, 7))}월 ${Number(week.slice(8))}일 주`
}

type CellState = {
  look?: Look
  /** 함께 움직이는 수업, 점심에 걸치는지, 바뀐 뒤에는 어디서 온 수업인지 */
  note?: string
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
  small,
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
  small: boolean
  dayOff: boolean
  state: CellState
  onClick: (ref: CellRef) => void
}) {
  const { look, note } = state
  const mark = cell && markOf(cell, changes)
  const lesson = hasLesson(cell)
  const subject = board.subjects.find((s) => s.id === cell?.subject_id)?.name ?? ''
  const teachers =
    cell?.teacher_ids.map((id) => board.teachers.find((t) => t.id === id)?.name ?? '?') ?? []
  const room = board.rooms.find((r) => r.id === cell?.room_id)?.name
  // 미리 보는 칸은 아직 저장한 변경이 아니다
  const kind =
    mark && mark !== '휴강' && mark !== '행사' && look !== 'moved' && look !== 'source'
      ? mark
      : null
  const text = !cell
    ? ''
    : cell.status === 'event'
      ? (cell.memo ?? '행사')
      : lesson
        ? subject
        : mark === '교체' || look === 'moved'
          ? '빈 시간'
          : '휴강'
  return (
    <button
      type="button"
      disabled={dayOff}
      data-tip={tip && kind && !look ? `${tip}\n${TIP[kind]}` : tip}
      data-look={look}
      data-cell={refKey(cellRef)}
      aria-pressed={look === 'source'}
      aria-label={`${label} ${text || '빈 칸'} ${lesson ? teachers.join(', ') : ''}${kind ? ` · ${kind}` : ''}${note ? ` · ${note}` : ''}`}
      onClick={() => onClick(cellRef)}
      className={cn(
        // 위에 붙은 줄과 왼쪽 열에 가리지 않게 스크롤 여백을 둔다
        'scroll-mt-60 scroll-mb-4 scroll-ml-16 max-md:scroll-mt-80',
        'flex w-full flex-col justify-center overflow-hidden text-center focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500',
        small
          ? 'h-[60px] rounded-cell px-2.5 text-[13px] leading-[1.35]'
          : 'h-16 px-2.5 text-[13px]',
        look ? LOOK[look] : mark ? 'bg-changed-bg' : dayOff ? 'bg-subtle' : 'hover:bg-subtle',
        look === 'open' && 'hover:bg-brand-500/25',
        look === 'wide' && 'hover:bg-brand-50',
        look === 'dim' && 'cursor-default',
      )}
    >
      <span
        className={cn(
          'w-full font-medium',
          // 열이 좁아 과목 이름이 잘리기 쉬우니, 자리가 남으면 두 줄까지 쓴다
          note ? 'truncate' : 'line-clamp-2 leading-[1.25] break-keep wrap-anywhere',
          cell && !lesson && !look && 'text-changed-fg',
        )}
      >
        {text ||
          ((look === 'open' || look === 'wide' || look === 'moved') && (
            <span className="text-fg-muted">빈 시간</span>
          ))}
      </span>
      {cell && (lesson || cell.locked) && (
        <span
          className={cn(
            'w-full truncate text-xs',
            look !== 'source' && look !== 'dim' && 'text-fg-secondary',
          )}
        >
          {[
            // 교실만 바뀐 칸은 어디로 바뀌었는지가 먼저 보여야 한다
            kind === '교실' && room,
            lesson && teachers.join(', '),
            cell.locked && '고정',
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      )}
      {note && (
        <span className={cn('w-full truncate text-[11px]', look !== 'source' && 'text-brand-600')}>
          {note}
        </span>
      )}
    </button>
  )
}
