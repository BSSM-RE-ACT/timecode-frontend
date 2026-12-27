import { useCallback, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import type { BoardCell, BoardRead, CellRef, ChangeRead } from '@timecode/api'
import { AlertBanner, Button, cn } from '@timecode/ui'
import { TABS } from '../../layout/nav'
import { Page } from '../../layout/Page'
import { addDays, dayName, mondayOf, nextSchoolDay, shortDate, weekday } from '../../schedule/dates'
import { query, request } from '../../schedule/http'
import { useLockToggle } from '../../schedule/locks'
import { useBoard, useScheduleMutation } from '../../schedule/queries'
import { showSnackbar } from '../../schedule/snackbarStore'
import { UndoButtons } from '../../schedule/UndoButtons'
import { useUndo } from '../../schedule/useUndo'
import { cellTip, findCell, indexBoard, refKey, sameRef } from '../../timetable/board'
import { Select } from '../../timetable/Select'
import { LoadError, Skeleton } from '../../timetable/States'
import { checkWeek, whyNotMovable, type SwapCheck } from '../../timetable/swap'
import { TipLayer } from '../../timetable/TipLayer'
import { classesOf, PERIODS, slotLabel } from '../../timetable/week'
import { lessonRun, markOf, revertible } from './cellChange'
import { CellMenu, type MenuItem } from './CellMenu'
import { hasLesson } from './changeForm'
import { dateParam } from './dateParam'
import { EditDialog } from './EditDialog'
import { RangeDialog } from './RangeDialog'
import { SubstituteDialog } from './SubstituteDialog'
import { SwapDialog } from './SwapDialog'
import { togetherWeek } from './together'

type Open =
  | { kind: 'swap'; cell: CellRef; target?: CellRef }
  | { kind: 'substitute' | 'edit' | 'cancel'; cell: CellRef }
  | { kind: 'event'; cell?: CellRef }

/** 전체 시간표에서 칸을 누르고 메뉴를 골라 바꾼다. 나이스 전체시간표관리와 같은 순서 */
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

  const [menu, setMenu] = useState<{ cell: CellRef; anchor: DOMRect } | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  const [open, setOpen] = useState<Open | null>(null)
  const [moving, setMoving] = useState<CellRef | null>(null)
  const checks = useMemo(() => {
    if (!board || !index || !moving) return null
    const result = checkWeek(board, index, moving)
    // 다른 반과 함께 바꾸면 되는 칸도 고를 수 있다. 어느 반인지는 창에서 보여 준다
    const blocked = board.days.flatMap((d) =>
      PERIODS.map((n) => ({ date: d.date, period_number: n, group_id: moving.group_id })).filter(
        (at) => result.get(refKey(at))?.ok === false,
      ),
    )
    for (const key of togetherWeek(board, index, [moving], blocked).keys())
      result.set(key, { ok: true, kind: 'swap' })
    return result
  }, [board, index, moving])

  const lock = useLockToggle()
  const { undo } = useUndo()
  const revert = useScheduleMutation(
    (c: ChangeRead) => request('DELETE', `/api/changes/${c.id}${query({ version: c.version })}`),
    () => showSnackbar('변경을 되돌렸어요', { label: '취소', run: () => undo.mutate(undefined) }),
  )

  const go = (to: string) => {
    setMoving(null)
    set({ date: to })
  }
  /** 주말은 건너뛴다 */
  const step = (n: 1 | -1) => {
    if (weekly) return go(addDays(week, n * 7))
    const next = addDays(date, n)
    go(n < 0 && weekday(next) > 5 ? addDays(date, -3) : nextSchoolDay(next))
  }

  const itemsFor = (ref: CellRef): MenuItem[] => {
    if (!board) return []
    const cell = findCell(board, ref)
    const lesson = hasLesson(cell)
    const locked = cell?.locked ? '고정된 칸이에요. 고정을 먼저 풀어 주세요' : null
    const fixed = locked ?? whyNotMovable(cell)
    const last = cell && revertible(cell, changes)
    const show = (kind: 'substitute' | 'edit' | 'cancel' | 'event') => () =>
      setOpen({ kind, cell: ref })
    const edits: MenuItem[] = lesson
      ? [
          { label: '수업교체', disabled: fixed, run: () => setOpen({ kind: 'swap', cell: ref }) },
          { label: '수업이동', disabled: fixed, run: () => setMoving(ref) },
          { label: '수업변경', disabled: locked, run: show('edit') },
          { label: '결보강', disabled: locked, run: show('substitute') },
          { label: '행사처리', disabled: locked, run: show('event') },
          { label: '휴강', disabled: locked, run: show('cancel') },
        ]
      : cell?.status === 'event'
        ? []
        : [{ label: '수업추가', disabled: locked, run: show('edit') }]
    if (cell?.change_ids.length)
      edits.push({
        label: '변경 되돌리기',
        disabled:
          locked ?? (last ? null : '여러 칸에 걸린 변경이에요. 이력·경고에서 되돌려 주세요'),
        run: () => last && revert.mutate(last),
      })
    if (cell)
      edits.push({
        label: cell.locked ? '고정 풀기' : '고정',
        disabled: lock.ready ? null : '고정 목록을 불러오는 중이에요',
        run: () => lock.toggle.mutate({ date: ref.date, cell }),
      })
    return edits
  }

  const onCell = (ref: CellRef, anchor: DOMRect) => {
    if (!moving) return setMenu({ cell: ref, anchor })
    if (sameRef(ref, moving)) return setMoving(null)
    if (ref.group_id !== moving.group_id) return showSnackbar('같은 반의 칸으로만 옮길 수 있어요')
    const check = checks?.get(refKey(ref))
    if (check && !check.ok) return showSnackbar(check.reason)
    setOpen({ kind: 'swap', cell: moving, target: ref })
    setMoving(null)
  }

  const classes = board ? classesOf(board) : []
  const grades = [...new Set(classes.flatMap((g) => g.grade ?? []))].sort()
  const rows = classes.filter((g) => !grade || g.grade === grade)
  const days = board?.days.filter((d) => weekly || d.date === date) ?? []
  const label = (ref: CellRef) =>
    `${index?.groupCode(ref.group_id)} ${slotLabel(ref.date, ref.period_number)}`
  const close = () => setOpen(null)
  const arrow =
    'flex size-8 items-center justify-center rounded-md border border-line-strong text-fg-secondary hover:bg-subtle'

  return (
    <Page
      title="시간표 변경"
      description="바꿀 칸을 누르고 메뉴에서 골라 주세요."
      tabs={TABS.changes}
      actions={<UndoButtons />}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-y border-line py-3 text-[13px] text-fg-muted">
        <label className="flex items-center gap-2">
          학년
          <Select value={grade} onChange={(e) => set({ grade: e.target.value.replace('0', '') })}>
            <option value={0}>전체</option>
            {grades.map((g) => (
              <option key={g} value={g}>
                {g}학년
              </option>
            ))}
          </Select>
        </label>
        <div className="flex items-center gap-2">
          <label htmlFor="change-date">일자</label>
          <button
            type="button"
            className={arrow}
            aria-label={weekly ? '이전 주' : '이전 날'}
            onClick={() => step(-1)}
          >
            ‹
          </button>
          <input
            id="change-date"
            type="date"
            className="h-8 rounded-md border border-line-strong bg-canvas px-2 text-[13px] font-medium text-fg"
            value={date}
            onChange={(e) => e.target.value && go(nextSchoolDay(e.target.value))}
          />
          <button
            type="button"
            className={arrow}
            aria-label={weekly ? '다음 주' : '다음 날'}
            onClick={() => step(1)}
          >
            ›
          </button>
        </div>
        <div role="radiogroup" aria-label="보기" className="flex items-center gap-3 text-fg">
          {[
            { value: false, text: '일별' },
            { value: true, text: '주별' },
          ].map((o) => (
            <label key={o.text} className="flex items-center gap-1.5">
              <input
                type="radio"
                name="view"
                className="accent-brand-500"
                checked={weekly === o.value}
                onChange={() => set({ view: o.value ? 'week' : null })}
              />
              {o.text}
            </label>
          ))}
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="ml-auto"
          disabled={!board}
          onClick={() => setOpen({ kind: 'event' })}
        >
          행사처리
        </Button>
      </div>

      {moving && board && index && (
        <AlertBanner
          tone="info"
          label="수업이동"
          action={
            <button type="button" className="hover:underline" onClick={() => setMoving(null)}>
              취소
            </button>
          }
        >
          {label(moving)} {index.lessonText(findCell(board, moving) ?? null)} — 옮길 칸을 눌러
          주세요. 점선 칸으로 옮길 수 있어요.
        </AlertBanner>
      )}

      {boardQuery.isError ? (
        <LoadError error={boardQuery.error} onRetry={() => boardQuery.refetch()} />
      ) : !board || !index ? (
        <Skeleton />
      ) : rows.length === 0 ? (
        <p className="border-y border-line py-16 text-center text-sm text-fg-muted">
          등록된 학급이 없어요. 엑셀 업로드에서 시간표를 먼저 올려 주세요.
        </p>
      ) : (
        <div className="max-h-[70vh] overflow-auto border-y border-line-strong">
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
                  rowSpan={2}
                  className="sticky top-0 left-0 z-20 border-b border-line-strong bg-canvas text-[13px] font-medium text-fg-secondary"
                >
                  반
                </th>
                {days.map((d) => (
                  <th
                    key={d.date}
                    scope="colgroup"
                    colSpan={PERIODS.length}
                    className="sticky top-0 z-10 h-8 border-l border-line-strong bg-canvas text-[13px] font-medium"
                  >
                    {weekly ? `${dayName(d.date)} ${Number(d.date.slice(8))}` : shortDate(d.date)}
                    {d.day_off && <span className="ml-2 font-normal text-fg-muted">수업 없음</span>}
                  </th>
                ))}
              </tr>
              <tr>
                {days.flatMap((d) =>
                  PERIODS.map((n) => (
                    <th
                      key={d.date + n}
                      scope="col"
                      aria-label={slotLabel(d.date, n)}
                      className={cn(
                        'sticky top-8 z-10 h-7 border-b border-b-line-strong bg-canvas text-xs font-normal text-fg-secondary',
                        n === 1 && 'border-l border-l-line-strong',
                      )}
                    >
                      {weekly ? n : `${n}교시`}
                    </th>
                  )),
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((g) => (
                <tr key={g.id}>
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
                            tip={cell && cellTip(index, { ...cell, date: d.date }, label(ref))}
                            label={label(ref)}
                            weekly={weekly}
                            dayOff={d.day_off}
                            chosen={sameRef(moving, ref) || sameRef(menu?.cell ?? null, ref)}
                            check={checks?.get(refKey(ref))}
                            moving={!!moving}
                            onClick={onCell}
                          />
                        </td>
                      )
                    }),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-fg-muted">
        노란 칸은 기본 시간표에서 바뀐 칸이에요. (교) 교체·이동 · (보) 결보강 · (변) 수업변경 · (실)
        교실변경
      </p>

      {menu && (
        <CellMenu
          title={`${label(menu.cell)}`}
          anchor={menu.anchor}
          items={itemsFor(menu.cell)}
          onClose={closeMenu}
        />
      )}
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
  if (open.kind === 'swap')
    return (
      <SwapDialog board={opened} cell={open.cell} initialTarget={open.target} onClose={onClose} />
    )
  if (open.kind === 'substitute')
    return <SubstituteDialog board={opened} cell={open.cell} onClose={onClose} />
  if (open.kind === 'edit') return <EditDialog board={opened} cell={open.cell} onClose={onClose} />
  const { cell } = open
  return (
    <RangeDialog
      board={opened}
      initial={{
        type: open.kind,
        date: cell?.date ?? date,
        ...(cell && {
          scope: 'group',
          groupId: cell.group_id,
          grade: opened.groups.find((g) => g.id === cell.group_id)?.grade ?? null,
          teacherId: findCell(opened, cell)?.teacher_ids[0] ?? null,
          periods: lessonRun(opened, cell).map((r) => r.period_number),
        }),
      }}
      onClose={onClose}
    />
  )
}

const PREFIX = { 교체: '(교)', 결보강: '(보)', 변경: '(변)', 교실: '(실)' }

function CellButton({
  board,
  cell,
  cellRef,
  changes,
  tip,
  label,
  weekly,
  dayOff,
  chosen,
  check,
  moving,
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
  chosen: boolean
  check: SwapCheck | undefined
  moving: boolean
  onClick: (ref: CellRef, anchor: DOMRect) => void
}) {
  const mark = cell && markOf(cell, changes)
  const lesson = hasLesson(cell)
  const subject = board.subjects.find((s) => s.id === cell?.subject_id)?.name ?? ''
  const teachers =
    cell?.teacher_ids.map((id) => board.teachers.find((t) => t.id === id)?.name ?? '?') ?? []
  const prefix = mark && mark !== '휴강' && mark !== '행사' ? PREFIX[mark] : ''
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
      data-tip={tip}
      aria-haspopup={moving ? undefined : 'menu'}
      aria-label={`${label} ${prefix}${text || '빈 칸'} ${lesson ? teachers.join(', ') : ''}`}
      onClick={(e) => onClick(cellRef, e.currentTarget.getBoundingClientRect())}
      className={cn(
        'flex w-full flex-col justify-center overflow-hidden text-left hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500',
        weekly ? 'h-12 px-1 text-[11px]' : 'h-16 px-2.5 text-[13px]',
        chosen || check?.ok ? 'bg-brand-50' : mark ? 'bg-changed-bg' : dayOff && 'bg-subtle',
        mark && 'inset-shadow-[2px_0_0_var(--color-changed)]',
        check?.ok && 'outline-1 -outline-offset-2 outline-brand-500 outline-dashed',
        moving && !chosen && !check?.ok && 'opacity-40',
        chosen && 'outline-2 -outline-offset-2 outline-brand-500',
      )}
    >
      <span className={cn('w-full truncate font-medium', cell && !lesson && 'text-changed-fg')}>
        {prefix && <span className="text-changed-fg">{prefix}</span>}
        {text}
      </span>
      {cell && (lesson || cell.locked) && (
        <span
          className={cn('w-full truncate text-fg-secondary', weekly ? 'text-[10px]' : 'text-xs')}
        >
          {[lesson && teachers.join(', '), cell.locked && '고정'].filter(Boolean).join(' · ')}
        </span>
      )}
    </button>
  )
}
