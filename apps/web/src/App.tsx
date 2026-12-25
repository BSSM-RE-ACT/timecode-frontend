import { useSyncExternalStore } from 'react'
import { OfflinePage } from './pages/OfflinePage'
import { MyLessonsPage } from './pages/MyLessonsPage'
import { Navigate, Route, Routes } from 'react-router'
import { StudentLayout } from './components/StudentLayout'
import { AskPage } from './pages/AskPage'
import { StudentPage } from './pages/StudentPage'
import { TeacherLoginPage } from './pages/TeacherLoginPage'

function subscribeNetwork(notify: () => void) {
  function reconnect() {
    document.documentElement.removeAttribute('data-offline')
    notify()
  }
  window.addEventListener('online', reconnect)
  window.addEventListener('offline', notify)
  return () => {
    window.removeEventListener('online', reconnect)
    window.removeEventListener('offline', notify)
  }
}

export function App() {
  const online = useSyncExternalStore(
    subscribeNetwork,
    () => navigator.onLine && !document.documentElement.hasAttribute('data-offline'),
  )
  if (!online) return <OfflinePage />
  return (
    <Routes>
      <Route element={<StudentLayout />}>
        <Route index element={<Navigate to="/weekly" replace />} />
        <Route path="weekly" element={<StudentPage view="weekly" />} />
        <Route path="weekly/teachers" element={<StudentPage view="teachers" />} />
        <Route path="weekly/rooms" element={<StudentPage view="rooms" />} />
        <Route path="today" element={<StudentPage view="today" />} />
        <Route path="ask" element={<AskPage />} />
        <Route path="teacher/me" element={<MyLessonsPage />} />
        <Route path="teacher/login" element={<TeacherLoginPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/weekly" replace />} />
    </Routes>
  )
}
