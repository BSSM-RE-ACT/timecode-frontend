import type { ReactNode } from 'react'
import { cn } from '@timecode/ui'

type Props = {
  title: string
  description?: string
  /** 다음 행동은 하나만 (Figma 05 상태) */
  children?: ReactNode
  /** 오류는 바로 읽어 준다 */
  isError?: boolean
  /** 빈 화면에만 — 표시를 넣는다 */
  mark?: boolean
  className?: string
}

/** 빈 화면·에러 화면 (Figma 05 상태·반응형) */
export function StateMessage({ title, description, children, isError, mark, className }: Props) {
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={cn(
        'flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-xl border border-line bg-surface p-5 text-center md:min-h-[420px]',
        className,
      )}
    >
      {mark && (
        <span aria-hidden="true" className="text-[32px] leading-[1.3] font-bold text-line-strong">
          —
        </span>
      )}
      <p className="text-sm leading-[1.5] font-medium break-keep">{title}</p>
      {description && (
        <p className="text-xs leading-[1.4] break-keep text-fg-muted">{description}</p>
      )}
      {children}
    </div>
  )
}
