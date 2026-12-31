import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { Button, cn } from '@timecode/ui'
import { showSnackbar } from '../schedule/snackbarStore'
import { dayOf, periodOf, slotName, SLOTS, type Plan } from './model'
import { cellKey, editCells, pasteEdits, sheetCells, suggest, type Edit, type Range } from './sheet'
import type { PlanStore } from './usePlan'
import type { PlanData } from './usePlanData'

type Props = { plan: Plan; store: PlanStore; data: PlanData }
type Point = { row: number; slot: number }
/** caret: F2나 더블 클릭으로 들어와 좌우 방향키가 글자 사이를 움직인다 */
type Editing = { text: string; caret: boolean; pick: number }

const ALL = Array.from({ length: SLOTS }, (_, i) => i)
const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}
const clamp = (n: number, max: number) => Math.min(Math.max(n, 0), max)

/** 엑셀처럼 칸에 과목과 교사를 바로 적는다. 한 줄 = 학급, 35칸 = 월1 ~ 금7 (TCF-59) */
export function SheetStep({ plan, store, data }: Props) {
  const { groups } = data
  const [active, setActive] = useState<Point>({ row: 0, slot: 0 })
  const [corner, setCorner] = useState<Point>({ row: 0, slot: 0 })
  const [editing, setEditing] = useState<Editing | null>(null)
  const [popup, setPopup] = useState({ left: 0, top: 0 })
  const input = useRef<HTMLInputElement>(null)
  const cells = useMemo(() => sheetCells(plan, data), [plan, data])
  const closed = useMemo(() => new Set(plan.closed), [plan.closed])

  const group = groups[active.row]
  /** 아래가 다른 학년이면 진한 줄로 나눈다 */
  const lastOfGrade = (row: number) =>
    row < groups.length - 1 && groups[row + 1]!.grade !== groups[row]!.grade
  const cellAt = (p: Point) => cells.get(cellKey(groups[p.row]!.id, p.slot))
  const current = group && cellAt(active)
  const hints = useMemo(
    () => (editing && group ? suggest(editing.text, group.id, data, plan) : []),
    [editing, group, data, plan],
  )
  const range: Range = {
    top: Math.min(active.row, corner.row),
    bottom: Math.max(active.row, corner.row),
    left: Math.min(active.slot, corner.slot),
    right: Math.max(active.slot, corner.slot),
  }
  const single = range.top === range.bottom && range.left === range.right

  // 한글 첫 글자부터 받으려면 고른 칸에 늘 입력창이 있고 포커스가 가 있어야 한다
  useLayoutEffect(() => {
    input.current?.focus({ preventScroll: true })
    input.current?.closest('td')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active])
  const isEditing = editing !== null
  useLayoutEffect(() => {
    const box = isEditing && input.current?.getBoundingClientRect()
    if (box) setPopup({ left: Math.min(box.left, window.innerWidth - 250), top: box.bottom + 2 })
  }, [isEditing, active])

  if (!group)
    return (
      <p className="py-16 text-center text-sm text-fg-secondary">
        등록된 학급이 없어요.{' '}
        <Link to="/master/groups" className="font-medium text-brand-500 underline">
          학급 추가하러 가기
        </Link>
      </p>
    )

  const select = (p: Point, extend = false) => {
    const next = { row: clamp(p.row, groups.length - 1), slot: clamp(p.slot, SLOTS - 1) }
    setCorner(next)
    if (!extend) setActive(next)
  }
  const write = (edits: Edit[]) => {
    const changed = edits.filter(
      (e) => (cells.get(cellKey(e.groupId, e.slot))?.text ?? '') !== e.text.trim(),
    )
    if (changed.length) store.set(editCells(plan, changed, data))
  }
  const commit = (text = editing?.text) => {
    setEditing(null)
    if (text !== undefined) write([{ groupId: group.id, slot: active.slot, text }])
  }
  const inRange = (text: string) =>
    groups
      .slice(range.top, range.bottom + 1)
      .flatMap((g) =>
        ALL.slice(range.left, range.right + 1).map((slot) => ({ groupId: g.id, slot, text })),
      )

  const onKeyDown = (e: KeyboardEvent) => {
    // 한글을 조합하는 동안의 Enter·방향키는 글자를 끝내는 키다. 뒤이어 한 번 더 온다
    if (e.nativeEvent.isComposing) return
    const meta = e.ctrlKey || e.metaKey
    const arrow = ARROWS[e.key]
    const go = (row: number, slot: number) => {
      e.preventDefault()
      const chosen = editing && hints[editing.pick]
      if (editing) commit(chosen || editing.text)
      select({ row: active.row + row, slot: active.slot + slot })
    }
    if (e.key === 'Enter') return go(e.shiftKey ? -1 : 1, 0)
    if (e.key === 'Tab') {
      const slot = active.slot + (e.shiftKey ? -1 : 1)
      // 줄 끝에서는 표를 빠져나갈 수 있게 둔다
      if (slot >= 0 && slot < SLOTS) go(0, e.shiftKey ? -1 : 1)
      return
    }

    if (editing) {
      if (e.key === 'Escape') setEditing(null)
      else if (arrow && arrow[0] && hints.length) {
        e.preventDefault()
        const n = hints.length + 1
        setEditing({ ...editing, pick: ((editing.pick + 1 + arrow[0] + n) % n) - 1 })
      } else if (arrow && !editing.caret) go(...arrow)
      return
    }

    if (arrow) {
      e.preventDefault()
      const from = e.shiftKey ? corner : active
      const far = meta ? SLOTS : 1
      select({ row: from.row + arrow[0] * far, slot: from.slot + arrow[1] * far }, e.shiftKey)
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      const from = e.shiftKey ? corner : active
      select({ row: from.row, slot: e.key === 'Home' ? 0 : SLOTS - 1 }, e.shiftKey)
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      write(inRange(''))
    } else if (e.key === 'F2') {
      e.preventDefault()
      setEditing({ text: current?.text ?? '', caret: true, pick: -1 })
    } else if (e.key === 'Escape') setCorner(active)
    else if (meta && e.code === 'KeyZ') {
      e.preventDefault()
      if (!e.shiftKey && store.canUndo) store.undo()
    } else if (meta && e.code === 'KeyA') {
      e.preventDefault()
      setActive({ row: 0, slot: 0 })
      setCorner({ row: groups.length - 1, slot: SLOTS - 1 })
    }
  }

  const onCopy = (e: ClipboardEvent) => {
    if (editing) return
    e.preventDefault()
    const rows = groups.slice(range.top, range.bottom + 1).map((_, r) =>
      ALL.slice(range.left, range.right + 1)
        .map((slot) => cellAt({ row: range.top + r, slot })?.text ?? '')
        .join('\t'),
    )
    e.clipboardData.setData('text/plain', rows.join('\n'))
    if (e.type === 'cut') write(inRange(''))
  }
  const onPaste = (e: ClipboardEvent) => {
    if (editing) return
    e.preventDefault()
    const raw = e.clipboardData.getData('text/plain')
    if (!raw) return
    const { edits, skipped } = pasteEdits(raw, range, groups)
    write(edits)
    if (skipped) showSnackbar(`표에 맞는 자리가 없는 ${skipped}칸은 넣지 않았어요.`)
  }

  const pointOf = (e: MouseEvent): Point | null => {
    const td = (e.target as Element).closest<HTMLElement>('td[data-slot]')
    return td && { row: Number(td.dataset.row), slot: Number(td.dataset.slot) }
  }
  const onMouseDown = (e: MouseEvent) => {
    const p = pointOf(e)
    if (!p || e.button !== 0) return
    if (editing && p.row === active.row && p.slot === active.slot) return
    e.preventDefault()
    commit()
    select(p, e.shiftKey)
    input.current?.focus({ preventScroll: true })
  }

  const problems = groups.flatMap((_, row) =>
    ALL.filter((slot) => cellAt({ row, slot })?.problem).map((slot) => ({ row, slot })),
  )
  const nextProblem = () => {
    const order = (p: Point) => p.row * SLOTS + p.slot
    select(problems.find((p) => order(p) > order(active)) ?? problems[0]!)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-12 z-30 flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-y border-line bg-canvas py-2 text-sm md:top-0">
        <p className="min-w-0">
          <span className="font-medium">
            {group.code} {slotName(active.slot)}
          </span>{' '}
          <span className="text-fg-secondary">
            {current?.text ?? '과목과 교사를 띄어 적어요. 엑셀에서 복사한 표도 붙여넣을 수 있어요.'}
          </span>
          {current?.problem && (
            <span role="alert" className="block text-[13px] text-cancel-fg">
              {current.problem}
            </span>
          )}
        </p>
        {problems.length > 0 && (
          <Button size="sm" variant="secondary" onClick={nextProblem}>
            확인할 칸 {problems.length}개
          </Button>
        )}
      </div>

      <div className="overflow-x-auto border-y border-line">
        <table
          className="w-max table-fixed border-separate border-spacing-0 text-fg"
          onMouseDown={onMouseDown}
          onMouseOver={(e) => {
            const p = e.buttons === 1 && !editing ? pointOf(e) : null
            if (p) setCorner(p)
          }}
          onDoubleClick={(e) => {
            if (pointOf(e) && !editing)
              setEditing({ text: current?.text ?? '', caret: true, pick: -1 })
          }}
        >
          <colgroup>
            <col className="w-16" />
            <col span={SLOTS} className="w-[68px]" />
          </colgroup>
          <thead>
            <tr>
              <th
                rowSpan={2}
                className="sticky left-0 z-20 border-b border-line bg-canvas"
                aria-label="학급"
              />
              {ALL.filter((s) => s % 7 === 0).map((s) => (
                <th
                  key={s}
                  scope="colgroup"
                  colSpan={7}
                  className="h-6 border-l border-l-fg-muted text-center text-xs font-medium text-fg"
                >
                  {slotName(s)[0]}
                </th>
              ))}
            </tr>
            <tr>
              {ALL.map((s) => (
                <th
                  key={s}
                  scope="col"
                  aria-label={slotName(s)}
                  className={cn(
                    'h-6 border-r border-b border-line p-0 text-center font-mono text-[11px] font-normal text-fg-muted',
                    s % 7 === 0 && 'border-l border-l-fg-muted',
                  )}
                >
                  {periodOf(s)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g, row) => (
              <tr key={g.id}>
                <th
                  scope="row"
                  className={cn(
                    'sticky left-0 z-20 border-b border-line bg-canvas pr-2 text-left text-[13px] font-normal text-fg-secondary',
                    lastOfGrade(row) && 'border-b-fg-muted',
                  )}
                >
                  {g.code}{' '}
                  <span className="font-mono text-[11px] text-fg-muted">
                    {
                      ALL.filter(
                        (slot) =>
                          cellAt({ row, slot })?.problem === undefined && cellAt({ row, slot }),
                      ).length
                    }
                  </span>
                </th>
                {ALL.map((slot) => {
                  const cell = cellAt({ row, slot })
                  const here = row === active.row && slot === active.slot
                  const chosen =
                    !single &&
                    row >= range.top &&
                    row <= range.bottom &&
                    slot >= range.left &&
                    slot <= range.right
                  return (
                    <td
                      key={slot}
                      data-row={row}
                      data-slot={slot}
                      data-tip={
                        cell?.problem
                          ? `${g.code} ${slotName(slot)}\n${cell.text}\n${cell.problem}`
                          : undefined
                      }
                      className={cn(
                        'relative h-11 scroll-mt-28 scroll-ml-16 cursor-cell overflow-hidden border-r border-b border-line px-1 text-center select-none',
                        slot % 7 === 0 && 'border-l border-l-fg-muted',
                        dayOf(slot) === dayOf(slot + 1) &&
                          periodOf(slot) === 4 &&
                          'border-r-line-strong',
                        lastOfGrade(row) && 'border-b-fg-muted',
                        closed.has(slot) && 'bg-subtle',
                        chosen && 'bg-brand-50',
                        here && 'outline-2 -outline-offset-2 outline-brand-500',
                      )}
                    >
                      {cell && (
                        <span
                          className={cn(
                            'block text-[11px] leading-[1.25] break-all',
                            cell.problem && 'text-cancel-fg underline decoration-dotted',
                          )}
                        >
                          <span className={cn(cell.rest ? 'line-clamp-1' : 'line-clamp-2')}>
                            {cell.subject}
                          </span>
                          {cell.rest && (
                            <span
                              className={cn('line-clamp-1', !cell.problem && 'text-fg-secondary')}
                            >
                              {cell.rest}
                            </span>
                          )}
                        </span>
                      )}
                      {here && (
                        <input
                          ref={input}
                          aria-label={`${g.code} ${slotName(slot)}`}
                          aria-invalid={cell?.problem ? true : undefined}
                          autoComplete="off"
                          spellCheck={false}
                          value={editing?.text ?? ''}
                          onChange={(e) =>
                            setEditing({
                              text: e.target.value,
                              caret: editing?.caret ?? false,
                              pick: -1,
                            })
                          }
                          onKeyDown={onKeyDown}
                          onCopy={onCopy}
                          onCut={onCopy}
                          onPaste={onPaste}
                          onBlur={() => editing && commit()}
                          className={cn(
                            'absolute inset-0.5 px-0.5 text-center text-[12px] outline-none',
                            editing ? 'bg-canvas' : 'cursor-cell bg-transparent caret-transparent',
                          )}
                        />
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs leading-[1.6] text-fg-muted">
        예: 수학 김민준 · 체육 박서준 체육관. 과목만 적으면 그 반의 같은 과목 교사를 따라가요. 칸을
        지우면 그 수업의 시수도 줄어요. 이름이 기준 데이터에 없으면{' '}
        <Link to="/master/subjects" className="underline underline-offset-2">
          여기서 추가
        </Link>
        해 주세요.
      </p>

      {editing &&
        hints.length > 0 &&
        createPortal(
          <ul
            aria-label="입력 후보"
            className="fixed z-50 w-60 overflow-hidden rounded-md border border-line-strong bg-canvas py-1 text-[13px] text-fg shadow-md"
            style={popup}
          >
            {hints.map((hint, i) => (
              <li key={hint}>
                <button
                  type="button"
                  tabIndex={-1}
                  className={cn(
                    'block w-full truncate px-2.5 py-1.5 text-left hover:bg-subtle',
                    i === editing.pick && 'bg-brand-50',
                  )}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    commit(hint)
                    select({ row: active.row + 1, slot: active.slot })
                  }}
                >
                  {hint}
                </button>
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </div>
  )
}
