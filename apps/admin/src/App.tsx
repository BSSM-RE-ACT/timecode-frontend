import { Navigate, Outlet, Route, Routes } from 'react-router'
import { isSuperAdmin, useMe } from './auth'
import { AdminLayout } from './layout/AdminLayout'
import { Page } from './layout/Page'
import { TABS } from './layout/nav'
import { AuditPage } from './ops/AuditPage'
import { BackupsPage } from './ops/BackupsPage'
import { NotificationsPage } from './ops/NotificationsPage'
import { StatusPage } from './ops/StatusPage'
import { TokensPage } from './ops/TokensPage'
import { UsersPage } from './ops/UsersPage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'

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
        <Route
          path="upload"
          element={
            <Page
              title="엑셀 업로드"
              description="양식에 맞춘 엑셀을 올리면 검증 후 미리보기를 보여 줘요."
            />
          }
        />
        <Route path="master">
          <Route index element={<Navigate to="teachers" replace />} />
          <Route
            path="teachers"
            element={<Page title="교사" description="기준 데이터" tabs={TABS.master} />}
          />
          <Route
            path="rooms"
            element={<Page title="교실" description="기준 데이터" tabs={TABS.master} />}
          />
          <Route
            path="groups"
            element={<Page title="그룹" description="기준 데이터" tabs={TABS.master} />}
          />
          <Route
            path="subjects"
            element={<Page title="과목" description="기준 데이터" tabs={TABS.master} />}
          />
          <Route
            path="periods"
            element={
              <Page
                title="교시표 · 휴일"
                description="기본 / 단축 / 시험 교시표와 휴일"
                tabs={TABS.master}
              />
            }
          />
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
              <Outlet />
            </SuperAdminOnly>
          }
        >
          <Route index element={<Navigate to="status" replace />} />
          <Route path="status" element={<StatusPage />} />
          <Route path="users" element={<UsersPage />} />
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
