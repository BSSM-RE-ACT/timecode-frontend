import { useState } from 'react'
import { cn } from '@timecode/ui'
import { Outlet, useLocation } from 'react-router'
import { ClassSettings } from './ClassSettings'
import { StudentHeader } from './StudentHeader'
import { BottomNavigation, WeeklyTabs } from './StudentNavigation'
import { loadPreferences, savePreferences, type StudentPreferences } from '../student-preferences'

export type StudentLayoutContext = {
  preferences: StudentPreferences
  openClassSettings: () => void
}

export function StudentLayout() {
  const [preferences, setPreferences] = useState(loadPreferences)
  const [isSettingsOpen, setSettingsOpen] = useState(false)
  const { pathname } = useLocation()
  const isWeekly = pathname.startsWith('/weekly')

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
  }

  const context: StudentLayoutContext = { preferences, openClassSettings }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <StudentHeader selectedClass={preferences.selectedClass} onOpenSettings={openClassSettings} />

      <main
        className={cn(
          'mx-auto flex w-full max-w-[1280px] flex-1 flex-col px-5 pt-1 pb-6 md:px-6 lg:px-10',
          isWeekly ? 'md:pt-7' : 'md:pt-20',
        )}
      >
        {isWeekly && <WeeklyTabs />}
        <Outlet context={context} />
      </main>

      <BottomNavigation onOpenSettings={openClassSettings} />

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
