import { MyLessonsPage } from './pages/MyLessonsPage'
import { Navigate, Route, Routes } from 'react-router'
import { StudentLayout } from './components/StudentLayout'
import { AskPage } from './pages/AskPage'
import { StudentPage } from './pages/StudentPage'
import { TeacherLoginPage } from './pages/TeacherLoginPage'

export function App() {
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
