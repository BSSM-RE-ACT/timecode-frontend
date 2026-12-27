import { cn } from '@timecode/ui'
import { weekdayLabel } from '../weekly-date'

type Props = {
  dates: string[]
  selected: string
  today: string
  onSelect: (date: string) => void
}

/** 요일 탭 */
export function DayTabs({ dates, selected, today, onSelect }: Props) {
  return (
    <div role="group" aria-label="요일" className="flex border-b border-line">
      {dates.map((date) => (
        <button
          key={date}
          type="button"
          aria-pressed={date === selected}
          aria-current={date === today ? 'date' : undefined}
          onClick={() => onSelect(date)}
          className={cn(
            '-mb-px min-h-11 flex-1 cursor-pointer border-b-2 text-sm whitespace-nowrap',
            date === selected ? 'border-fg font-medium' : 'border-transparent',
            date === today ? 'text-brand-600' : date === selected ? 'text-fg' : 'text-fg-muted',
          )}
        >
          {weekdayLabel(date)} {Number(date.slice(8))}
          {date === today && <span className="sr-only"> 오늘</span>}
        </button>
      ))}
    </div>
  )
}
