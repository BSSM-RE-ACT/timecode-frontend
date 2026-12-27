import { NavLink, useLocation } from 'react-router'
import { cn } from '@timecode/ui'
import todayIcon from '../assets/today.svg'
import todayActiveIcon from '../assets/today-active.svg'
import weekIcon from '../assets/week.svg'
import weekInactiveIcon from '../assets/week-inactive.svg'
import askIcon from '../assets/ask.svg'
import askActiveIcon from '../assets/ask-active.svg'
import settingsIcon from '../assets/settings.svg'
import settingsTodayIcon from '../assets/settings-today.svg'
import { UnreadDot } from './UnreadDot'
import { useWeeklySearch } from '../use-week'

const weeklyTabs = [
  { label: '학급', to: '/weekly' },
  { label: '선생님', to: '/weekly/teachers' },
  { label: '교실', to: '/weekly/rooms' },
] as const

export function WeeklyTabs() {
  const weeklySearch = useWeeklySearch()

  return (
    <nav aria-label="시간표 조회 대상" className="flex gap-5 border-b border-line md:hidden">
      {weeklyTabs.map(({ label, to }) => (
        <NavLink
          key={to}
          to={`${to}${weeklySearch}`}
          end
          className={({ isActive }) =>
            cn(
              'flex min-h-10 items-center border-b-2 pt-1 text-sm',
              isActive ? 'border-fg font-medium text-fg' : 'border-transparent text-fg-muted',
            )
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

type Props = { hasUnread: boolean; onOpenSettings: () => void }

export function BottomNavigation({ hasUnread, onOpenSettings }: Props) {
  const { pathname } = useLocation()
  const weeklySearch = useWeeklySearch()
  const isToday = pathname === '/today'
  const isAsk = pathname === '/ask'
  const isWeekly = pathname.startsWith('/weekly')

  const tabClass =
    'flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-[3px] text-[11px] leading-[1.5]'

  return (
    <nav
      aria-label="모바일 주 메뉴"
      className="sticky bottom-0 z-10 flex border-t border-line bg-canvas pt-2 pb-[max(10px,env(safe-area-inset-bottom))] md:hidden"
    >
      <NavLink
        to="/today"
        end
        className={cn(tabClass, isToday ? 'font-medium text-fg' : 'text-fg-muted')}
      >
        <img src={isToday ? todayActiveIcon : todayIcon} width={20} height={20} alt="" />
        오늘
      </NavLink>
      <NavLink
        to={`/weekly${weeklySearch}`}
        className={cn(tabClass, isWeekly ? 'font-medium text-fg' : 'text-fg-muted')}
      >
        <span className="relative">
          <img src={isWeekly ? weekIcon : weekInactiveIcon} width={20} height={20} alt="" />
          {hasUnread && <UnreadDot className="absolute -top-0.5 -right-1" />}
        </span>
        주간
      </NavLink>
      <NavLink to="/ask" className={cn(tabClass, isAsk ? 'font-medium text-fg' : 'text-fg-muted')}>
        <img src={isAsk ? askActiveIcon : askIcon} width={20} height={20} alt="" />
        물어보기
      </NavLink>
      <button
        type="button"
        onClick={onOpenSettings}
        aria-haspopup="dialog"
        className={cn(tabClass, 'cursor-pointer text-fg-muted')}
      >
        <img src={isToday ? settingsTodayIcon : settingsIcon} width={20} height={20} alt="" />
        설정
      </button>
    </nav>
  )
}
