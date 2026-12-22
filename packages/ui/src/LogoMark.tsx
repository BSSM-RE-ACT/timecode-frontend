import { cn } from './cn'

/** 로고 자리 (미확정). 로고가 정해지면 이 컴포넌트만 바꾼다. */
export function LogoMark({ suffix, className }: { suffix?: string; className?: string }) {
  return (
    <div className={cn('flex items-center gap-px', className)}>
      <span className="flex h-5 w-[68px] items-center justify-center rounded border border-dashed border-line-strong text-[9px] font-medium text-fg-muted">
        LOGO
      </span>
      {suffix && (
        <span className="font-mono text-[11px] leading-[1.3] whitespace-pre text-fg-muted">
          {'  '}
          {suffix}
        </span>
      )}
    </div>
  )
}
