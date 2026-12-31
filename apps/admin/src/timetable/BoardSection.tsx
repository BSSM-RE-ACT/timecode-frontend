import { memo, type DragEvent, type MouseEvent } from 'react'
import { cn } from '@timecode/ui'
import {
  cellTip,
  hasLesson,
  refKey,
  refOf,
  slotKey,
  type BoardIndex,
  type PlacedCell,
} from './board'
import { whyNotMovable, type SwapCheck } from './swap'
import type { BoardDay, CellRef } from '@timecode/api'
import { dayName, today } from '../schedule/dates'
import { shortPeriod, slotLabel } from './week'

/** lastOfGrade: 아래가 다른 학년이면 진한 줄로 나눈다 */
export type SectionRow = { id: number; label: string; lastOfGrade?: boolean }

type Props = {
  title: string
  note?: string
  rows: SectionRow[]
  cells: Map<number, Map<string, PlacedCell[]>>
  days: BoardDay[]
  periods: readonly number[]
  index: BoardIndex
  source: CellRef | null
  target: CellRef | null
  checks: Map<string, SwapCheck> | null
  empty: string
  onPick: (ref: CellRef) => void
  onPlace: (ref: CellRef, from?: CellRef) => void
  onFail: (reason: string) => void
}

const OTHER_ROW =
  '같은 학급 안에서만 바꿀 수 있어요. 같은 줄의 칸이나 같은 학급의 수업에 놓아 주세요.'

/** 3단 보기의 한 단 (교사·학반·특별실). 칸을 끌거나, 눌러서 고른 뒤 다른 칸을 누른다. */
export function BoardSection(p: Props) {
  const { rows, cells, source, target } = p

  const read = (e: MouseEvent | DragEvent) => {
    const td = (e.target as Element).closest<HTMLElement>('td[data-slot]')
    if (!td) return null
    const [date, period] = td.dataset.slot!.split('|') as [string, string]
    const rowId = Number(td.dataset.row)
    const list = cells.get(rowId)?.get(td.dataset.slot!) ?? []
    return { date, period_number: Number(period), rowId, list }
  }
  type Hit = NonNullable<ReturnType<typeof read>>

  /** 이 칸에 놓으면 고른 학급의 어느 칸과 바꾸는 건지 */
  const targetOf = (hit: Hit, from: CellRef): CellRef | null => {
    const own = cells.get(hit.rowId)?.get(slotKey(from.date, from.period_number)) ?? []
    const sameRow = own.some((c) => c.group_id === from.group_id)
    if (!sameRow && !hit.list.some((c) => c.group_id === from.group_id)) return null
    return { date: hit.date, period_number: hit.period_number, group_id: from.group_id }
  }
  const drop = (hit: Hit, from: CellRef) => {
    const to = targetOf(hit, from)
    if (to) p.onPlace(to, from)
    else p.onFail(OTHER_ROW)
  }

  const onClick = (e: MouseEvent) => {
    const hit = read(e)
    if (!hit) return
    const own = hit.list.length === 1 ? hit.list[0]! : undefined
    if (source && !target) {
      const to = targetOf(hit, source)
      if (to && refKey(to) !== refKey(source)) return p.onPlace(to)
    }
    if (!own) return
    const blocked = whyNotMovable(own)
    if (blocked) p.onFail(blocked)
    else p.onPick(refOf(own))
  }
  const onDragStart = (e: DragEvent) => {
    const hit = read(e)
    const cell = hit?.list.length === 1 ? hit.list[0]! : undefined
    if (!cell) return e.preventDefault()
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', refKey(refOf(cell)))
    p.onPick(refOf(cell))
  }
  const onDrop = (e: DragEvent) => {
    const hit = read(e)
    const [date, period, group] = e.dataTransfer.getData('text/plain').split('|')
    if (!hit || !date || !period || !group) return
    e.preventDefault()
    drop(hit, { date, period_number: Number(period), group_id: Number(group) })
  }

  const now = today()
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-[17px] leading-[1.4] font-bold tracking-[-0.01em] text-fg">
          {p.title}
        </h2>
        {p.note && <p className="text-xs text-fg-muted">{p.note}</p>}
      </div>
      {rows.length === 0 ? (
        <p className="border-y border-line py-8 text-center text-sm text-fg-muted">{p.empty}</p>
      ) : (
        <div className="max-h-[272px] overflow-auto border-y border-line">
          <table
            className={cn(
              'w-full table-fixed border-separate border-spacing-0 text-fg',
              p.periods.length > 7 ? 'min-w-[1440px]' : 'min-w-[1140px]',
            )}
            onClick={onClick}
            onDragStart={onDragStart}
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDrop}
          >
            <colgroup>
              <col className="w-16" />
            </colgroup>
            <thead>
              <tr>
                <th rowSpan={2} className="sticky top-0 left-0 z-20 border-b border-line bg-canvas">
                  <span className="sr-only">{p.title}</span>
                </th>
                {p.days.map((d) => (
                  <th
                    key={d.date}
                    scope="colgroup"
                    colSpan={p.periods.length}
                    className={cn(
                      'sticky top-0 z-10 h-6 border-l border-l-fg-muted bg-canvas text-center text-xs font-medium',
                      d.date === now ? 'text-brand-500' : 'text-fg',
                    )}
                  >
                    {dayName(d.date)}
                  </th>
                ))}
              </tr>
              <tr>
                {p.days.flatMap((d) =>
                  p.periods.map((n) => (
                    <th
                      key={slotKey(d.date, n)}
                      scope="col"
                      aria-label={slotLabel(d.date, n)}
                      className={cn(
                        'sticky top-6 z-10 h-6 border-b border-l border-b-line bg-canvas p-0 text-center font-mono text-[11px] font-normal whitespace-nowrap text-fg-muted',
                        n === 1 ? 'border-l-fg-muted' : 'border-l-line',
                      )}
                    >
                      {shortPeriod(n)}
                    </th>
                  )),
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <Row
                  key={row.id}
                  row={row}
                  cells={cells.get(row.id)}
                  days={p.days}
                  periods={p.periods}
                  index={p.index}
                  source={source}
                  target={target}
                  checks={p.checks}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

type RowProps = Pick<Props, 'days' | 'periods' | 'index' | 'source' | 'target' | 'checks'> & {
  row: SectionRow
  cells: Map<string, PlacedCell[]> | undefined
}

const Row = memo(function Row({
  row,
  cells,
  days,
  periods,
  index,
  source,
  target,
  checks,
}: RowProps) {
  const inRow = (ref: CellRef) =>
    !!cells?.get(slotKey(ref.date, ref.period_number))?.some((c) => c.group_id === ref.group_id)
  const ownRow = !!source && inRow(source)

  return (
    <tr>
      <th
        scope="row"
        className={cn(
          'sticky left-0 z-10 truncate border-b border-line bg-canvas pr-2 text-left text-[13px] font-normal text-fg-secondary',
          row.lastOfGrade && 'border-b-fg-muted',
        )}
      >
        {row.label}
      </th>
      {days.flatMap((d) =>
        periods.map((n) => {
          const key = slotKey(d.date, n)
          const list = cells?.get(key) ?? []
          const cell = list[0]
          const has = (ref: CellRef | null) =>
            !!ref && slotKey(ref.date, ref.period_number) === key && inRow(ref)
          const candidate =
            !!source &&
            !target &&
            (ownRow || list.some((c) => c.group_id === source.group_id)) &&
            !!checks?.get(`${key}|${source.group_id}`)?.ok
          const marked = !!cell && cell.status !== 'normal'
          const slot = slotLabel(d.date, n)
          return (
            <td
              key={key}
              data-slot={key}
              data-row={row.id}
              data-tip={
                list.length ? list.map((c) => cellTip(index, c, slot)).join('\n') : undefined
              }
              draggable={list.length === 1 && whyNotMovable(cell) === null}
              className={cn(
                'relative h-[33px] overflow-hidden border-b border-line px-0.5 text-center select-none',
                n === 1 ? 'border-l border-l-fg-muted' : 'border-l border-l-line',
                row.lastOfGrade && 'border-b-fg-muted',
                d.day_off && !marked && 'bg-subtle',
                list.length === 1 && 'cursor-grab hover:bg-subtle',
                marked && 'bg-changed-bg',
                candidate && 'outline-1 -outline-offset-2 outline-brand-500 outline-dashed',
                (has(source) || has(target)) &&
                  'bg-brand-50 outline-2 -outline-offset-2 outline-brand-500',
              )}
            >
              {cell && <CellText cell={cell} index={index} extra={list.length - 1} />}
            </td>
          )
        }),
      )}
    </tr>
  )
})

function CellText({ cell, index, extra }: { cell: PlacedCell; index: BoardIndex; extra: number }) {
  const text = cell.status === 'event' ? '행사' : index.subjectName(cell.subject_id)
  return (
    <span
      className={cn(
        'line-clamp-2 leading-[1.15] break-all',
        text.length > 2 ? 'text-[10px] tracking-[-0.06em]' : 'text-[11px]',
        !hasLesson(cell) && 'text-fg-muted',
        cell.status === 'cancelled' && 'line-through',
      )}
    >
      {text}
      {extra > 0 && <span className="text-fg-muted">+{extra}</span>}
    </span>
  )
}
