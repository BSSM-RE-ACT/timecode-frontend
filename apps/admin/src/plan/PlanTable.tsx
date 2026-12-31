import type { DragEvent, MouseEvent } from 'react'
import { cn } from '@timecode/ui'
import type { Option, View } from './board'
import { dayOf, periodOf, slotName, SLOTS, type Grid, type Plan } from './model'
import type { PlanData } from './usePlanData'

type Props = {
  grid: Grid
  plan: Plan
  data: PlanData
  view: View
  prefix: string
  /** 고른 카드 번호. 없으면 -1 */
  card: number
  options: Option[] | null
  onSelect: (id: string | null) => void
  onPlace: (id: string, slot: number) => void
}

const ALL = Array.from({ length: SLOTS }, (_, i) => i)

/** 한 줄 = 학급·교사·교실 하나, 35칸 = 월1 ~ 금7 */
export function PlanTable(p: Props) {
  const { grid, plan, data, view, card, options } = p
  const source = { group: data.groups, teacher: data.teachers, room: data.rooms }[view]
  const rows = source
    .map((x) => ({
      key: `${p.prefix}${x.id}`,
      id: x.id,
      label: view === 'group' ? data.group(x.id) : x.name,
      grade: 'grade' in x ? x.grade : null,
    }))
    .filter((r) => grid.rows.has(r.key))
  const closed = new Set(plan.closed)

  const read = (e: MouseEvent | DragEvent) => {
    const td = (e.target as Element).closest<HTMLElement>('td[data-slot]')
    return td && { slot: Number(td.dataset.slot), row: td.dataset.row! }
  }
  const cardAt = (hit: { slot: number; row: string }) => grid.rows.get(hit.row)?.[hit.slot] ?? -1

  const onClick = (e: MouseEvent) => {
    const hit = read(e)
    if (!hit) return
    const here = cardAt(hit)
    if (card !== -1 && here === card) return p.onSelect(null)
    // 고른 수업과 같은 줄이면 놓을 자리, 다른 줄이면 다른 수업을 고른 것으로 본다
    if (card !== -1 && grid.resources[card]!.includes(hit.row))
      return p.onPlace(grid.cards[card]!.id, hit.slot)
    p.onSelect(here === -1 ? null : grid.cards[here]!.id)
  }
  const onDragStart = (e: DragEvent) => {
    const hit = read(e)
    const here = hit ? cardAt(hit) : -1
    if (here === -1) return e.preventDefault()
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', grid.cards[here]!.id)
    p.onSelect(grid.cards[here]!.id)
  }
  const onDrop = (e: DragEvent) => {
    const hit = read(e)
    const id = e.dataTransfer.getData('text/plain')
    const c = grid.index.get(id)
    if (!hit || c === undefined) return
    e.preventDefault()
    if (grid.resources[c]!.includes(hit.row)) p.onPlace(id, hit.slot)
  }

  const text = (c: number) => {
    const { lesson } = grid.cards[c]!
    return view === 'group'
      ? data.subject(lesson.subjectId)
      : lesson.groupIds.map(data.group).join(' ')
  }
  const tip = (c: number, slot: number) => {
    const { lesson } = grid.cards[c]!
    const room = lesson.roomId === null ? '홈교실' : data.room(lesson.roomId)
    return [
      `${slotName(slot)}${grid.fixed[c] ? ' · 고정' : ''}`,
      `${lesson.groupIds.map(data.group).join(', ')} ${data.subject(lesson.subjectId)}`,
      `${lesson.teacherIds.map(data.teacher).join(', ') || '교사 없음'} · ${room}`,
    ].join('\n')
  }

  if (!rows.length)
    return <p className="py-10 text-center text-sm text-fg-muted">보여 줄 줄이 없어요.</p>
  return (
    <div className="overflow-x-auto border-y border-line">
      <table
        className="w-full min-w-[1140px] table-fixed border-separate border-spacing-0 text-fg"
        onClick={onClick}
        onDragStart={onDragStart}
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
      >
        <colgroup>
          <col className={view === 'group' ? 'w-16' : 'w-24'} />
        </colgroup>
        <thead>
          <tr>
            <th
              rowSpan={2}
              className="sticky left-0 z-10 border-b border-line bg-canvas"
              aria-label="이름"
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
                  'h-6 border-r border-b border-line p-0 text-center font-mono text-[11px] font-normal whitespace-nowrap text-fg-muted',
                  s % 7 === 0 && 'border-l border-l-fg-muted',
                )}
              >
                {periodOf(s)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const next = rows[i + 1]
            const lastOfGrade = !!next && next.grade !== r.grade
            const row = grid.rows.get(r.key)!
            const target = card !== -1 && grid.resources[card]!.includes(r.key)
            const off = new Set(view === 'teacher' ? plan.teacherOff[r.id] : [])
            const hours = row.filter((c) => c !== -1).length
            return (
              <tr key={r.key}>
                <th
                  scope="row"
                  className={cn(
                    'sticky left-0 z-10 truncate border-b border-line bg-canvas pr-2 text-left text-[13px] font-normal text-fg-secondary',
                    lastOfGrade && 'border-b-fg-muted',
                  )}
                >
                  {r.label} <span className="font-mono text-[11px] text-fg-muted">{hours}</span>
                </th>
                {row.map((c, s) => {
                  const mine = c !== -1 && c === card
                  // 이어지는 수업은 사이 선을 지워 한 덩어리로 보이게 한다
                  const joined = c !== -1 && c === row[s + 1] && dayOf(s) === dayOf(s + 1)
                  return (
                    <td
                      key={s}
                      data-slot={s}
                      data-row={r.key}
                      data-tip={c === -1 ? undefined : tip(c, s)}
                      draggable={c !== -1 && !grid.fixed[c]}
                      className={cn(
                        'relative h-[33px] overflow-hidden border-r border-b border-line px-0.5 text-center select-none',
                        s % 7 === 0 && 'border-l border-l-fg-muted',
                        joined && 'border-r-transparent',
                        lastOfGrade && 'border-b-fg-muted',
                        (closed.has(s) || off.has(s)) && 'bg-subtle',
                        c !== -1 && 'cursor-pointer hover:bg-subtle',
                        target &&
                          !mine &&
                          options?.[s]?.ok &&
                          'cursor-pointer outline-1 -outline-offset-2 outline-brand-500 outline-dashed',
                        mine && 'bg-brand-50 outline-2 -outline-offset-2 outline-brand-500',
                      )}
                    >
                      {c !== -1 && (
                        <span
                          className={cn(
                            'line-clamp-2 text-[10px] leading-[1.15] break-all',
                            text(c).length > 2 && 'tracking-[-0.06em]',
                          )}
                        >
                          {text(c)}
                        </span>
                      )}
                      {c !== -1 && grid.fixed[c] && (
                        <i
                          aria-label="고정"
                          className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-fg-secondary"
                        />
                      )}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
