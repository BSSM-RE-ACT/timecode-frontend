import { cn } from './cn'

/** 밑줄 탭 항목 스타일 */
export function tabClassName(active: boolean) {
  return cn(
    '-mb-px shrink-0 border-b-2 pt-1.5 pb-2 text-sm leading-[1.5] whitespace-nowrap transition',
    active
      ? 'border-fg font-medium text-fg'
      : 'border-transparent text-fg-muted hover:text-fg-secondary',
  )
}
