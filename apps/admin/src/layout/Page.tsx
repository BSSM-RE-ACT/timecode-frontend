import type { ReactNode } from 'react'
import { NavLink } from 'react-router'
import { PageHeader, Tabs, tabClassName } from '@timecode/ui'
import type { Tab } from './nav'

type Props = {
  title: string
  description?: ReactNode
  actions?: ReactNode
  tabs?: Tab[]
  children?: ReactNode
}

/** 화면 공통 틀: 제목·설명·오른쪽 동작 → (탭) → 본문 */
export function Page({ title, description, actions, tabs, children }: Props) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={title} description={description} actions={actions} />
      {tabs && (
        <Tabs>
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className={({ isActive }) => tabClassName(isActive)}
            >
              {t.label}
            </NavLink>
          ))}
        </Tabs>
      )}
      {children ?? <ComingSoon />}
    </div>
  )
}

function ComingSoon() {
  return (
    <div className="flex h-64 items-center justify-center rounded-md border border-dashed border-line-strong text-sm text-fg-muted">
      준비 중인 화면이에요.
    </div>
  )
}
