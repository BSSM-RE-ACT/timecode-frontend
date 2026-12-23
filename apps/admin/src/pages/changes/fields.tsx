import type { ReactNode } from 'react'
import { cn } from '@timecode/ui'

export const inputClass =
  'h-[43px] w-full rounded-md border border-line-strong bg-surface px-3 text-sm leading-[1.5] text-fg disabled:bg-subtle disabled:text-fg-muted'

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-2 text-[13px] leading-[1.4] font-medium text-fg-muted">
      {label}
      {children}
    </label>
  )
}

/** 버튼이 여러 개라 label 로 감쌀 수 없는 항목 */
export function FieldGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <p className="text-[13px] leading-[1.4] font-medium text-fg-muted">{label}</p>
      {children}
    </div>
  )
}

type Option<T> = { value: T; label: string }

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className="flex overflow-x-auto rounded-md border border-line-strong">
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'flex-1 px-1 py-[9px] text-[13px] leading-[1.4] font-medium whitespace-nowrap',
            i > 0 && 'border-l border-line-strong',
            value === o.value ? 'bg-fg text-white' : 'text-fg-secondary hover:bg-subtle',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** 값이 숫자 id 인 선택 상자. 안 고르면 null */
export function IdSelect({
  options,
  value,
  onChange,
  placeholder,
  disabled,
}: {
  options: (Option<number> & { disabled?: boolean })[]
  value: number | null
  onChange: (value: number | null) => void
  placeholder: string
  disabled?: boolean
}) {
  return (
    <select
      className={inputClass}
      value={value ?? ''}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value} disabled={o.disabled}>
          {o.label}
        </option>
      ))}
    </select>
  )
}
