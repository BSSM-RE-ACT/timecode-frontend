import { cn } from './cn'
import { wordmarkPaths } from './wordmark'

/** 확정 로고 (timecode_, o가 시계). 색은 brand-600 */
export function LogoMark({ suffix, className }: { suffix?: string; className?: string }) {
  return (
    <div className={cn('flex items-center gap-px', className)}>
      <svg
        viewBox="0 0 9200 1610"
        role="img"
        aria-label="timecode"
        className="h-[18px] w-auto shrink-0 text-brand-600"
      >
        <g
          transform="translate(-3,1547) scale(1,-1)"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth={81.9}
          strokeLinejoin="round"
        >
          {wordmarkPaths.map(([x, d]) => (
            <path key={x} transform={`translate(${x},0)`} d={d} />
          ))}
          <g strokeWidth={96} strokeLinecap="round">
            <line x1={5568.2} y1={539} x2={5568.2} y2={754} />
            <line x1={5568.2} y1={539} x2={5698.1} y2={464} />
          </g>
          <rect x={8506.6} y={-41} width={696.3} height={266.2} rx={79.9} stroke="none" />
        </g>
      </svg>
      {suffix && (
        <span className="font-mono text-[11px] leading-[1.3] whitespace-pre text-fg-muted">
          {'  '}
          {suffix}
        </span>
      )}
    </div>
  )
}
