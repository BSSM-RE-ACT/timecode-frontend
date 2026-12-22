import type { ReactNode } from 'react'

type Props = {
  title: string
  description?: ReactNode
  /** 오른쪽 버튼·주 이동 등 */
  actions?: ReactNode
}

export function PageHeader({ title, description, actions }: Props) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl leading-[1.35] font-bold tracking-[-0.01em] text-fg">{title}</h1>
        {description && <p className="text-sm leading-[1.5] text-fg-secondary">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
