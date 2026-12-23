import { Navigate, Route, Routes } from 'react-router'
import { isSuperAdmin, useMe } from './auth'
import { AdminLayout } from './layout/AdminLayout'
import { Page } from './layout/Page'
import { TABS } from './layout/nav'
import { PeriodsPage } from './master/PeriodsPage'
import {
  GroupsPage,
  RoomsPage,
  RosterPage,
  SubjectsPage,
  TeachersPage,
  TermsPage,
} from './master/pages'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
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
        <Route index element={<Navigate to="/timetable" replace />} />

        {/* 시간표 */}
        <Route path="timetable">
          <Route
            index
            element={
              <Page
                title="3단 보기"
                description="교사·학급·교실 시간표를 한 화면에서 보고 고쳐요."
                tabs={TABS.timetable}
              />
            }
          />
          <Route
            path="rooms"
            element={
              <Page
                title="특별실"
                description="실습실·음악실 등 사용 현황과 빈 시간"
                tabs={TABS.timetable}
              />
            }
          />
          <Route
            path="hours"
            element={
              <Page
                title="시수 통계"
                description="교사별 주간 시수와 보강 — 보강을 공평하게 나누기 위한 화면"
                tabs={TABS.timetable}
              />
            }
          />
        </Route>
        <Route
          path="changes"
          element={<Page title="변경 등록" description="날짜별 보강·교체·취소를 등록해요." />}
        />

        {/* 데이터 */}
        <Route path="upload" element={<UploadPage />} />
        <Route path="master">
          <Route index element={<Navigate to="teachers" replace />} />
          <Route path="teachers" element={<TeachersPage />} />
          <Route path="roster" element={<RosterPage />} />
          <Route path="rooms" element={<RoomsPage />} />
          <Route path="groups" element={<GroupsPage />} />
          <Route path="subjects" element={<SubjectsPage />} />
          <Route path="periods" element={<PeriodsPage />} />
          <Route path="terms" element={<TermsPage />} />
        </Route>
        <Route
          path="history"
          element={<Page title="이력·경고" description="모든 수정 기록과 겹침 경고" />}
        />

        {/* 관리 */}
        <Route
          path="ops"
          element={
            <SuperAdminOnly>
              <OpsIndex />
            </SuperAdminOnly>
          }
        />
        {TABS.ops.map((t) => (
          <Route
            key={t.to}
            path={t.to.slice(1)}
            element={
              <SuperAdminOnly>
                <Page title="운영" description="super_admin 전용" tabs={TABS.ops} />
              </SuperAdminOnly>
            }
          />
        ))}

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

function OpsIndex() {
  return <Navigate to="/ops/status" replace />
}
