import { blockOf, periodName, type BoardCell } from '@timecode/api'
import { cn } from '@timecode/ui'
import type { Names } from '../../schedule/names'

type Props = {
  title: string
  cells: BoardCell[]
  names: Names
  periods: readonly number[]
  /** 교사 단위로 볼 때 학급 이름을 같이 적는다 */
  showGroup?: boolean
  /** 칸 고정 토글. 없으면 버튼을 숨긴다 */
  onToggleLock?: (period: number) => void
  lockDisabled?: boolean
}

/** 하루치 시간표, 교시는 위에서 아래로 (변경을 얹은 모습) */
export function PreviewStrip({
  title,
  cells,
  names,
  periods,
  showGroup,
  onToggleLock,
  lockDisabled,
}: Props) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="text-[17px] leading-[1.4] font-bold tracking-[-0.01em] text-fg">{title}</h2>
      <div className="divide-y divide-line border-y border-line">
        {periods.map((n) => {
          const cell = cells.find((c) => c.period_number === n)
          return (
            <div key={n} className="flex items-center gap-3 py-1">
              <div className="flex w-20 shrink-0 flex-col items-start gap-1 text-[13px] leading-[1.3] text-fg-secondary">
                <span className={blockOf(n) ? undefined : 'font-mono'}>{periodName(n)}</span>
                {cell && onToggleLock && (
                  <button
                    type="button"
                    aria-pressed={cell.locked}
                    aria-label={`${n}교시 ${cell.locked ? '고정 풀기' : '고정'}`}
                    title={cell.locked ? '누르면 고정을 풀어요' : '고정하면 바꿀 수 없어요'}
                    disabled={lockDisabled}
                    onClick={() => onToggleLock(n)}
                    className={cn(
                      'hover:text-fg',
                      cell.locked && 'font-medium text-fg underline underline-offset-2',
                    )}
                  >
                    {cell.locked ? '고정됨' : '고정'}
                  </button>
                )}
              </div>
              {cell ? (
                <Cell cell={cell} names={names} showGroup={showGroup} />
              ) : (
                <p className="flex h-[60px] items-center px-2.5 text-[13px] text-fg-muted">
                  수업 없음
                </p>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

function Cell({ cell, names, showGroup }: { cell: BoardCell; names: Names; showGroup?: boolean }) {
  const { base, status } = cell
  const off = status === 'cancelled' || status === 'event'
  const teachers = (ids: number[]) => ids.map(names.teacher).join(', ')
  // 바뀐 것만 취소선으로 보여 준다: 과목 → 교사 → 교실 순
  const original =
    off || !base
      ? off && names.subject(cell.subject_id)
      : base.subject_id !== cell.subject_id
        ? names.subject(base.subject_id)
        : String(base.teacher_ids) !== String(cell.teacher_ids)
          ? teachers(base.teacher_ids)
          : base.room_id !== cell.room_id && names.room(base.room_id)
  const detail = [
    showGroup && !blockOf(cell.period_number) && names.group(cell.group_id),
    !off && teachers(cell.teacher_ids),
    !off && base?.room_id !== cell.room_id && names.room(cell.room_id),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <div
      title={detail}
      className={cn(
        'flex min-h-[60px] min-w-0 flex-1 flex-col justify-center gap-0.5 overflow-hidden rounded-cell px-2.5 py-1.5 text-[11px] leading-[1.3] text-fg-secondary',
        status !== 'normal' && 'border-[1.5px] border-changed bg-changed-bg',
      )}
    >
      <p
        className={cn(
          'truncate text-sm leading-[1.3] font-bold',
          status === 'normal' ? 'text-fg' : 'text-changed-fg',
        )}
      >
        {off ? (status === 'event' ? '행사' : '휴강') : names.subject(cell.subject_id)}
      </p>
      {detail && <p className="truncate">{detail}</p>}
      {original && <p className="truncate text-fg-muted line-through">{original}</p>}
    </div>
  )
}
