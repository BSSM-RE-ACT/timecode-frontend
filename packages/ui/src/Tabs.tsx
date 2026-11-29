import type { ReactNode } from 'react'
import { cn } from './cn'

/** 밑줄 탭 줄. 항목은 라우터 링크 등을 넣고 className에 tabClassName(active)를 쓴다. */
export function Tabs({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <nav className={cn('flex gap-6 overflow-x-auto border-b border-line', className)}>
      {children}
    </nav>
  )
}
