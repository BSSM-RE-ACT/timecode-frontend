import type { ReactNode } from 'react'
import { cn } from './cn'

/** 밑줄 탭 줄. 항목은 라우터 링크 등을 넣고 className에 tabClassName(active)를 쓴다. */
export function Tabs({ children, className }: { children: ReactNode; className?: string }) {
  return (
    // 밑줄을 테두리로 그리고 항목을 겹치면 1px 넘쳐 세로 스크롤바가 생긴다. 그래서 안쪽 그림자로 그린다
    <nav
      className={cn(
        'flex gap-6 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_var(--color-line)]',
        className,
      )}
    >
      {children}
    </nav>
  )
}
