import { NavLink } from 'react-router'
import { cn } from '@timecode/ui'
import { formatClass, type StudentClass } from '../student-preferences'

const navigation = [
  { label: '오늘', to: '/today' },
  { label: '학급', to: '/weekly' },
  { label: '선생님', to: '/weekly/teachers' },
  { label: '교실', to: '/weekly/rooms' },
] as const

type Props = {
  selectedClass: StudentClass | null
  onOpenSettings: () => void
}

export function StudentHeader({ selectedClass, onOpenSettings }: Props) {
  const classLabel = formatClass(selectedClass)

  return (
    <header className="bg-bg-canvas md:border-b md:border-border-default">
      <div className="mx-auto flex h-[52px] max-w-[1280px] items-center justify-between px-5 md:h-[68px] md:px-6 lg:px-10">
        <div className="flex min-w-0 items-center md:gap-6 lg:gap-10">
          <NavLink
            to="/weekly"
            aria-label="TimeCode 주간 시간표"
            className="flex h-11 shrink-0 items-center"
          >
            <span className="flex h-6 w-[83px] items-center justify-center rounded-sm border border-dashed border-border-strong text-[10px] font-medium text-text-muted">
              LOGO
            </span>
          </NavLink>

          <nav aria-label="주 메뉴" className="hidden items-center gap-5 text-sm md:flex lg:gap-6">
            {navigation.map(({ label, to }) => (
              <NavLink
                key={to}
                to={to}
                end
                className={({ isActive }) =>
                  cn(
                    'flex min-h-11 items-center whitespace-nowrap',
                    isActive ? 'font-medium text-text-primary' : 'text-text-muted',
                  )
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-3 lg:gap-5">
          <button
            type="button"
            onClick={onOpenSettings}
            aria-haspopup="dialog"
            className="flex min-h-11 cursor-pointer items-center text-sm font-medium md:hidden"
          >
            {classLabel}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-haspopup="dialog"
            className="hidden min-h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border-strong py-1.5 pr-2.5 pl-3 md:flex"
          >
            <span className="text-xs font-normal text-text-muted">우리 반</span>
            <span className="whitespace-nowrap text-[13px] font-medium">{classLabel}</span>
            <span aria-hidden="true" className="text-[13px] text-text-muted">
              ⌄
            </span>
          </button>
          <NavLink
            to="/teacher/login"
            className="hidden min-h-11 items-center whitespace-nowrap text-sm text-text-secondary md:flex"
          >
            교사 로그인
          </NavLink>
        </div>
      </div>
    </header>
  )
}
