import { addDays, mondayOf, today } from '../schedule/dates'
import { weekLabel } from './week'

const arrow =
  'flex size-8 items-center justify-center rounded-md border border-line-strong text-fg-secondary hover:bg-subtle'

export function WeekNav({ week, onChange }: { week: string; onChange: (week: string) => void }) {
  const thisWeek = mondayOf(today())
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label="이전 주"
        className={arrow}
        onClick={() => onChange(addDays(week, -7))}
      >
        ‹
      </button>
      <p
        aria-live="polite"
        className="px-2 font-mono text-[13px] leading-[1.3] font-medium whitespace-nowrap text-fg"
      >
        {weekLabel(week)}
      </p>
      {week === thisWeek ? (
        <span className="w-[52px] text-center text-xs text-fg-muted">이번 주</span>
      ) : (
        <button
          type="button"
          className="w-[52px] text-xs text-brand-500 hover:underline"
          onClick={() => onChange(thisWeek)}
        >
          이번 주로
        </button>
      )}
      <button
        type="button"
        aria-label="다음 주"
        className={arrow}
        onClick={() => onChange(addDays(week, 7))}
      >
        ›
      </button>
    </div>
  )
}
