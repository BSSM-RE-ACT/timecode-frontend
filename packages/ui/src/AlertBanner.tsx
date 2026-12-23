import type { ReactNode } from 'react'
import { cn } from './cn'

type Tone = 'error' | 'changed' | 'success' | 'info'

const toneClass: Record<Tone, { border: string; label: string }> = {
  error: { border: 'border-cancel-fg', label: 'text-cancel-fg' },
  changed: { border: 'border-changed', label: 'text-changed-fg' },
  success: { border: 'border-success-fg', label: 'text-success-fg' },
  info: { border: 'border-fg-muted', label: 'text-fg-secondary' },
}

type Props = {
  tone?: Tone
  /** 왼쪽 굵은 라벨 (예: 오류, 변경) */
  label: string
  children: ReactNode
  action?: ReactNode
  className?: string
}

export function AlertBanner({ tone = 'info', label, children, action, className }: Props) {
  const t = toneClass[tone]
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-center gap-3 border-l-2 bg-subtle px-3.5 py-3',
        t.border,
        className,
      )}
    >
      <span className={cn('shrink-0 text-[13px] leading-[1.4] font-bold', t.label)}>{label}</span>
      <div className="min-w-0 flex-1 text-sm leading-[1.5] text-fg">{children}</div>
      {action && (
        <div className="shrink-0 text-[13px] leading-[1.4] font-medium text-fg-secondary">
          {action}
        </div>
      )}
    </div>
  )
}
