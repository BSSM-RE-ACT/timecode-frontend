import type { ReactNode } from 'react'
import { NavLink } from 'react-router'
import { cn, LogoMark } from '@timecode/ui'
import { NAV, type NavItem } from './nav'

export type SidebarUser = { name: string; roleLabel: string; isSuperAdmin: boolean }

type Props = {
  user: SidebarUser
  semester?: string
  warnings?: number
  onLogout: () => void
  onNavigate?: () => void
  /** 사용자 이름 위에 두는 화면 설정 */
  footer?: ReactNode
}

export function Sidebar({ user, semester, warnings, onLogout, onNavigate, footer }: Props) {
  const visible = (item: NavItem) => !item.superAdminOnly || user.isSuperAdmin

  return (
    <div className="flex h-full flex-col gap-0.5 px-4 pt-[22px] pb-5">
      <LogoMark suffix="admin" className="pb-6 pl-2" />

      <nav className="flex flex-col gap-0.5" aria-label="관리자 메뉴">
        {NAV.map((group) => {
          const items = group.items.filter(visible)
          if (items.length === 0) return null
          return (
            <div key={group.label} className="flex flex-col gap-0.5">
              <p className="pt-3 pb-1.5 pl-2 text-xs leading-[1.4] text-fg-muted">{group.label}</p>
              {items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center justify-between rounded-md px-2 py-[7px] text-sm leading-[1.5] transition',
                      isActive
                        ? 'bg-subtle font-medium text-fg'
                        : 'text-fg-secondary hover:bg-subtle/60 hover:text-fg',
                    )
                  }
                >
                  {item.label}
                  {item.badge === 'warnings' && !!warnings && (
                    <span className="font-mono text-[11px] leading-[1.3] text-changed-fg">
                      {warnings}
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          )
        })}
      </nav>

      <div className="flex-1" />

      {footer && <div className="pb-4 pl-2">{footer}</div>}

      <div className="flex items-end justify-between gap-2 pl-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="truncate text-[13px] leading-[1.4] font-medium text-fg">
            {user.name} · {user.roleLabel}
          </p>
          {semester && (
            <p className="font-mono text-[11px] leading-[1.3] text-fg-muted">{semester}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="shrink-0 text-xs leading-[1.4] text-fg-muted hover:text-fg-secondary"
        >
          로그아웃
        </button>
      </div>
    </div>
  )
}
