import { useState, useSyncExternalStore } from 'react'
import { AlertBanner } from '@timecode/ui'
import { OfflinePage } from './pages/OfflinePage'
import { FeedbackPage } from './pages/FeedbackPage'
import { FreePage } from './pages/FreePage'
import { MyLessonsPage } from './pages/MyLessonsPage'
import { Navigate, Route, Routes } from 'react-router'
import { StudentLayout } from './components/StudentLayout'
import { ComparePage } from './pages/ComparePage'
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
  // 쓰던 중에 끊기면 화면을 그대로 두고 알리기만 한다. 화면을 바꾸면 입력한 내용과 고른 대상이 사라진다.
  const [startedOnline, setStartedOnline] = useState(online)
  if (online && !startedOnline) setStartedOnline(true)
  if (!online && !startedOnline) return <OfflinePage />
  return (
    <>
      {!online && (
        <AlertBanner label="오프라인" className="sticky top-0 z-10">
          연결이 끊겼어요. 새로고침하면 마지막으로 본 시간표를 볼 수 있어요.
        </AlertBanner>
      )}
      <Routes>
        <Route element={<StudentLayout />}>
          <Route index element={<Navigate to="/weekly" replace />} />
          <Route path="weekly" element={<StudentPage view="weekly" />} />
          <Route path="weekly/teachers" element={<StudentPage view="teachers" />} />
          <Route path="weekly/rooms" element={<StudentPage view="rooms" />} />
          <Route path="today" element={<StudentPage view="today" />} />
          <Route path="compare" element={<ComparePage />} />
          <Route path="ask" element={<AskPage />} />
          <Route path="free" element={<FreePage />} />
          <Route path="feedback" element={<FeedbackPage />} />
          <Route path="teacher/me" element={<MyLessonsPage />} />
          <Route path="teacher/login" element={<TeacherLoginPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/weekly" replace />} />
      </Routes>
    </>
  )
}
