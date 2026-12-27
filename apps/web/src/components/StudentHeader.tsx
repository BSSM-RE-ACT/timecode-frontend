import { NavLink } from 'react-router'
import { cn, LogoMark } from '@timecode/ui'
import { useMe } from '../auth'
import { formatClass, type StudentClass } from '../student-preferences'
import { UnreadDot } from './UnreadDot'
import { useWeeklySearch } from '../use-week'

const navigation = [
  { label: '오늘', to: '/today' },
  { label: '학급', to: '/weekly' },
  { label: '선생님', to: '/weekly/teachers' },
  { label: '교실', to: '/weekly/rooms' },
  { label: '물어보기', to: '/ask' },
] as const

type Props = {
  selectedClass: StudentClass | null
  hasUnread: boolean
  onOpenSettings: () => void
}

export function StudentHeader({ selectedClass, hasUnread, onOpenSettings }: Props) {
  const me = useMe()
  const classLabel = formatClass(selectedClass)
  const weeklySearch = useWeeklySearch()

  return (
    <header className="bg-canvas md:border-b md:border-line">
      <div className="mx-auto flex h-[52px] max-w-[1280px] items-center justify-between px-5 md:h-[68px] md:px-6 lg:px-10">
        <div className="flex min-w-0 items-center md:gap-6 lg:gap-10">
          <NavLink
            to={`/weekly${weeklySearch}`}
            aria-label="TimeCode 주간 시간표"
            className="flex h-11 shrink-0 items-center"
          >
            <LogoMark />
          </NavLink>

          <nav aria-label="주 메뉴" className="hidden items-center gap-5 text-sm md:flex lg:gap-6">
            {navigation.map(({ label, to }) => (
              <NavLink
                key={to}
                to={to.startsWith('/weekly') ? `${to}${weeklySearch}` : to}
                end
                className={({ isActive }) =>
                  cn(
                    'flex min-h-11 items-center whitespace-nowrap',
                    isActive ? 'font-medium text-fg' : 'text-fg-muted',
                  )
                }
              >
                {label}
                {to === '/weekly' && hasUnread && <UnreadDot className="mb-2.5 ml-1" />}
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
            className="hidden min-h-8 cursor-pointer items-center gap-1.5 rounded-md border border-line-strong py-1.5 pr-2.5 pl-3 md:flex"
          >
            <span className="text-xs font-normal text-fg-muted">우리 반</span>
            <span className="whitespace-nowrap text-[13px] font-medium">{classLabel}</span>
            <span aria-hidden="true" className="text-[13px] text-fg-muted">
              ⌄
            </span>
          </button>
          <NavLink
            to="/teacher/login"
            aria-label={me.data ? '내 계정' : undefined}
            className="flex min-h-11 items-center text-[13px] text-fg-secondary md:text-sm"
          >
            <span className="max-w-24 truncate">
              {/* 명단에 없는 루트 관리자는 이름 자리에도 이메일이 온다 */}
              {!me.data ? '교사 로그인' : me.data.name === me.data.email ? '내 계정' : me.data.name}
            </span>
          </NavLink>
        </div>
      </div>
    </header>
  )
}
