import { cn } from '@timecode/ui'

/** 메뉴에 붙는 미확인 변경 배지 */
export function UnreadDot({ className }: { className?: string }) {
  return (
    <span className={cn('size-1.5 rounded-full bg-brand-500', className)}>
      <span className="sr-only">새로 바뀐 수업 있음</span>
    </span>
  )
}
