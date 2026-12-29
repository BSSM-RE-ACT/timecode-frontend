import { useEffect, useState } from 'react'
import { cn } from '@timecode/ui'
import { Link, Outlet, useLocation } from 'react-router'
import { useUnreadChanges, type UnreadChanges } from '../use-unread-changes'
import { ClassSettings } from './ClassSettings'
import { MaintenanceBanner } from './MaintenanceBanner'
import { StudentHeader } from './StudentHeader'
import { BottomNavigation, WeeklyTabs } from './StudentNavigation'
import {
  formatClass,
  loadPreferences,
  savePreferences,
  type StudentPreferences,
} from '../student-preferences'

export type StudentLayoutContext = {
  preferences: StudentPreferences
  openClassSettings: () => void
  unread: UnreadChanges
}

const PAGE_TITLES: Record<string, string> = {
  '/today': '오늘 시간표',
  '/weekly': '학급 시간표',
  '/weekly/teachers': '선생님 시간표',
  '/weekly/rooms': '교실 시간표',
  '/compare': '시간표 비교',
  '/ask': '시간표 물어보기',
  '/free': '빈 시간 찾기',
  '/feedback': '피드백 보내기',
  '/teacher/me': '내 수업 시간표',
  '/teacher/login': '교사 로그인',
}

export function StudentLayout() {
  const [preferences, setPreferences] = useState(loadPreferences)
  const [isSettingsOpen, setSettingsOpen] = useState(false)
  const [toast, setToast] = useState<{ text: string } | null>(null)
  const { pathname } = useLocation()
  const isWeekly = pathname.startsWith('/weekly')
  const isWide = isWeekly || ['/today', '/compare', '/teacher/me', '/free'].includes(pathname)
  const unread = useUnreadChanges(preferences)
  const { hasUnread } = unread

  useEffect(() => {
    document.title = `${PAGE_TITLES[pathname] ?? '시간표'} · 타임코드`
  }, [pathname])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 2500)
    return () => clearTimeout(timer)
  }, [toast])

  function openClassSettings() {
    setSettingsOpen(true)
  }

  function closeClassSettings() {
    setSettingsOpen(false)
  }

  function handleSave(next: StudentPreferences) {
    setPreferences(next)
    savePreferences(next)
    closeClassSettings()
    setToast({ text: `우리 반을 ${formatClass(next.selectedClass)}으로 저장했어요` })
  }

  const context: StudentLayoutContext = { preferences, openClassSettings, unread }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-20 focus:bg-canvas focus:p-3"
      >
        본문으로 건너뛰기
      </a>
      <MaintenanceBanner />
      <StudentHeader
        selectedClass={preferences.selectedClass}
        hasUnread={hasUnread}
        onOpenSettings={openClassSettings}
      />

      <main
        id="main"
        tabIndex={-1}
        className={cn(
          'mx-auto flex w-full max-w-[1280px] flex-1 flex-col px-5 outline-none pt-1 pb-6 md:px-6 lg:px-10',
          isWide ? 'md:pt-7' : 'md:pt-20',
        )}
      >
        {isWeekly && <WeeklyTabs />}
        <Outlet context={context} />
        {pathname !== '/feedback' && (
          <Link
            to="/feedback"
            state={{ from: pathname }}
            className="mt-6 flex min-h-11 items-center self-center text-[13px] text-fg-muted hover:text-fg-secondary hover:underline"
          >
            잘못된 곳이나 바라는 점이 있나요? 피드백 보내기
          </Link>
        )}
      </main>

      <BottomNavigation hasUnread={hasUnread} onOpenSettings={openClassSettings} />

      <div
        role="status"
        className="pointer-events-none fixed inset-x-5 bottom-[calc(80px+env(safe-area-inset-bottom))] z-20 flex justify-center md:bottom-6"
      >
        {toast && (
          <p className="rounded-md bg-fg px-4 py-2.5 text-sm leading-[1.5] text-white shadow-lg">
            {toast.text}
          </p>
        )}
      </div>

      {isSettingsOpen && (
        <ClassSettings
          preferences={preferences}
          onSave={handleSave}
          onDismiss={closeClassSettings}
        />
      )}
    </div>
  )
}
