import { NavLink, useLocation } from 'react-router'
import { cn } from '@timecode/ui'
import todayIcon from '../assets/today.svg'
import todayActiveIcon from '../assets/today-active.svg'
import weekIcon from '../assets/week.svg'
import weekInactiveIcon from '../assets/week-inactive.svg'
import settingsIcon from '../assets/settings.svg'
import settingsTodayIcon from '../assets/settings-today.svg'

const weeklyTabs = [
  { label: '학급', to: '/weekly' },
  { label: '선생님', to: '/weekly/teachers' },
  { label: '교실', to: '/weekly/rooms' },
] as const

export function WeeklyTabs() {
  return (
    <nav
      aria-label="시간표 조회 대상"
      className="flex gap-5 border-b border-border-default md:hidden"
    >
      {weeklyTabs.map(({ label, to }) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) =>
            cn(
              'flex min-h-10 items-center border-b-2 pt-1 text-sm',
              isActive
                ? 'border-text-primary font-medium text-text-primary'
                : 'border-transparent text-text-muted',
            )
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

type Props = { onOpenSettings: () => void }

export function BottomNavigation({ onOpenSettings }: Props) {
  const { pathname } = useLocation()
  const isToday = pathname === '/today'
  const isWeekly = pathname.startsWith('/weekly')

  const tabClass =
    'flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-[3px] text-[11px] leading-[1.5]'

  return (
    <nav
      aria-label="모바일 주 메뉴"
      className="sticky bottom-0 z-10 flex border-t border-border-default bg-bg-canvas pt-2 pb-[max(10px,env(safe-area-inset-bottom))] md:hidden"
    >
      <NavLink
        to="/today"
        end
        className={cn(tabClass, isToday ? 'font-medium text-text-primary' : 'text-text-muted')}
      >
        <img src={isToday ? todayActiveIcon : todayIcon} width={20} height={20} alt="" />
        오늘
      </NavLink>
      <NavLink
        to="/weekly"
        className={cn(tabClass, isWeekly ? 'font-medium text-text-primary' : 'text-text-muted')}
      >
        <img src={isWeekly ? weekIcon : weekInactiveIcon} width={20} height={20} alt="" />
        주간
      </NavLink>
      <button
        type="button"
        onClick={onOpenSettings}
        aria-haspopup="dialog"
        className={cn(tabClass, 'cursor-pointer text-text-muted')}
      >
        <img src={isToday ? settingsTodayIcon : settingsIcon} width={20} height={20} alt="" />
        설정
      </button>
    </nav>
  )
}
