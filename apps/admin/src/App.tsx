import { Navigate, Outlet, Route, Routes } from 'react-router'
import { DraftPage } from './assistant/DraftPage'
import { NoticePage } from './assistant/NoticePage'
import { SheetPage } from './assistant/SheetPage'
import { isSuperAdmin, useMe } from './auth'
import { FeedbackPage } from './feedback/FeedbackPage'
import { HomePage } from './home/HomePage'
import { AdminLayout } from './layout/AdminLayout'
import { AuditPage } from './ops/AuditPage'
import { BackupsPage } from './ops/BackupsPage'
import { LoginsPage } from './ops/LoginsPage'
import { NotificationsPage } from './ops/NotificationsPage'
import { StatusPage } from './ops/StatusPage'
import { TokensPage } from './ops/TokensPage'
import { AfterschoolPage } from './master/AfterschoolPage'
import { PeriodsPage } from './master/PeriodsPage'
import { GroupsPage, RoomsPage as RoomDataPage, TermsPage } from './master/pages'
import { StaffPage } from './master/StaffPage'
import { SubjectsPage } from './master/SubjectsPage'
import { AfterschoolChangePage, DaySettingsPage } from './pages/changes/ChangePages'
import { TeacherAbsencePage } from './pages/changes/TeacherAbsencePage'
import { TimetablePage } from './pages/changes/TimetablePage'
import { HistoryPage } from './pages/history/HistoryPage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PlanPage } from './plan/PlanPage'
import { BoardPage } from './timetable/BoardPage'
import { HoursPage } from './timetable/HoursPage'
import { PrintPage } from './timetable/PrintPage'
import { RoomsPage } from './timetable/RoomsPage'
import { SwapHelperPage } from './timetable/SwapHelperPage'
import { UploadPage } from './upload/UploadPage'

/** 운영 탭은 super_admin 만 */
function SuperAdminOnly({ children }: { children: React.ReactNode }) {
  const me = useMe()
  if (!me.data || !isSuperAdmin(me.data)) return <Navigate to="/" replace />
  return children
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<AdminLayout />}>
        <Route index element={<HomePage />} />

        {/* 시간표 */}
        <Route path="timetable">
          <Route index element={<BoardPage />} />
          <Route path="swap" element={<SwapHelperPage />} />
          <Route path="print" element={<PrintPage />} />
          <Route path="rooms" element={<RoomsPage />} />
          <Route path="hours" element={<HoursPage />} />
        </Route>
        <Route path="changes">
          <Route index element={<TimetablePage />} />
          <Route path="teacher" element={<TeacherAbsencePage />} />
          <Route path="afterschool" element={<AfterschoolChangePage />} />
          <Route path="days" element={<DaySettingsPage />} />
        </Route>
        <Route path="plan" element={<PlanPage />} />
        <Route path="assistant">
          <Route index element={<DraftPage />} />
          <Route path="sheet" element={<SheetPage />} />
          <Route path="notice" element={<NoticePage />} />
        </Route>

        {/* 데이터 */}
        <Route path="upload" element={<UploadPage />} />
        <Route path="master">
          <Route index element={<Navigate to="staff" replace />} />
          <Route path="staff" element={<StaffPage />} />
          {/* 합치기 전 주소 */}
          <Route path="teachers" element={<Navigate to="/master/staff" replace />} />
          <Route path="roster" element={<Navigate to="/master/staff" replace />} />
          <Route path="rooms" element={<RoomDataPage />} />
          <Route path="groups" element={<GroupsPage />} />
          <Route path="afterschool" element={<AfterschoolPage />} />
          <Route path="subjects" element={<SubjectsPage />} />
          <Route path="periods" element={<PeriodsPage />} />
          <Route path="terms" element={<TermsPage />} />
        </Route>
        <Route path="history" element={<HistoryPage />} />

        {/* 관리 */}
        <Route path="feedback" element={<FeedbackPage />} />
        <Route
          path="ops"
          element={
            <SuperAdminOnly>
              <Outlet />
            </SuperAdminOnly>
          }
        >
          <Route index element={<Navigate to="status" replace />} />
          <Route path="status" element={<StatusPage />} />
          <Route path="logins" element={<LoginsPage />} />
          <Route path="users" element={<Navigate to="/master/staff" replace />} />
          <Route path="tokens" element={<TokensPage />} />
          <Route path="backups" element={<BackupsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="audit" element={<AuditPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
