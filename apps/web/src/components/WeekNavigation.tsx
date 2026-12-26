import { cn } from '@timecode/ui'
import { shiftWeek, weekLabel } from '../weekly-date'

type Props = {
  week: string
  currentWeek: string
  onChange: (week: string) => void
  /** 모바일에서 날짜를 숨기고 화살표만 보여 준다 (날짜가 표에 있는 화면) */
  compact?: boolean
}

const arrowClass =
  'flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-fg-secondary hover:bg-subtle active:bg-line disabled:cursor-default disabled:opacity-50 md:size-8 md:border md:border-line-strong'

export function WeekNavigation({ week, currentWeek, onChange, compact }: Props) {
  const previous = shiftWeek(week, -1)
  const next = shiftWeek(week, 1)

  return (
    <div role="group" aria-label="주 이동" className="flex min-w-0 items-center gap-1">
      <button
        type="button"
        aria-label="지난주"
        className={arrowClass}
        disabled={previous === null}
        onClick={() => previous !== null && onChange(previous)}
      >
        <span
          aria-hidden="true"
          className="size-2.5 translate-x-0.5 -rotate-45 border-t-2 border-l-2 md:size-2"
        />
      </button>
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-x-2 gap-y-0.5 px-1 md:flex-row md:px-2.5">
        <p
          aria-live="polite"
          className={cn(
            'text-center font-mono text-[13px] leading-[1.3] font-medium',
            // 해가 바뀌는 주는 연도까지 나와서 길다
            weekLabel(week).length < 15 && 'whitespace-nowrap',
            compact && 'sr-only md:not-sr-only',
          )}
        >
          {weekLabel(week)}
        </p>
        {week === currentWeek ? (
          <span
            className={cn(
              'shrink-0 text-xs text-fg-secondary md:w-12 md:text-center',
              compact && 'hidden md:inline',
            )}
          >
            이번 주
          </span>
        ) : (
          <button
            type="button"
            className="min-h-8 shrink-0 cursor-pointer text-xs text-brand-500 hover:underline md:w-12"
            onClick={() => onChange(currentWeek)}
          >
            이번 주로
          </button>
        )}
      </div>
      <button
        type="button"
        aria-label="다음 주"
        className={arrowClass}
        disabled={next === null}
        onClick={() => next !== null && onChange(next)}
      >
        <span
          aria-hidden="true"
          className="size-2.5 -translate-x-0.5 rotate-45 border-t-2 border-r-2 md:size-2"
        />
      </button>
    </div>
  )
}
