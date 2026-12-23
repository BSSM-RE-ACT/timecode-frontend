import { cn } from '@timecode/ui'
import { FONT_SIZES, type FontSize } from './useFontSize'

type Props = { size: FontSize; onChange: (size: FontSize) => void }

export function FontSizeControl({ size, onChange }: Props) {
  return (
    <div
      role="group"
      aria-label="글자 크기"
      className="flex items-center gap-2 text-xs text-fg-muted"
    >
      <span className="mr-1">글자</span>
      {FONT_SIZES.map((s) => (
        <button
          key={s.key}
          type="button"
          aria-pressed={size === s.key}
          onClick={() => onChange(s.key)}
          className={cn(
            'py-1',
            size === s.key ? 'font-medium text-fg' : 'text-fg-muted hover:text-fg-secondary',
          )}
        >
          {s.label}
        </button>
      ))}
    </div>
  )
}
