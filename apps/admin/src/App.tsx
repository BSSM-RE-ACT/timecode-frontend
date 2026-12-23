import { Navigate, Route, Routes } from 'react-router'
import { isSuperAdmin, useMe } from './auth'
import { AdminLayout } from './layout/AdminLayout'
import { Page } from './layout/Page'
import { TABS } from './layout/nav'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { BoardPage } from './timetable/BoardPage'
import { HoursPage } from './timetable/HoursPage'
import { PrintPage } from './timetable/PrintPage'
import { RoomsPage } from './timetable/RoomsPage'
import { SwapHelperPage } from './timetable/SwapHelperPage'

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
          <Route index element={<BoardPage />} />
          <Route path="swap" element={<SwapHelperPage />} />
          <Route path="print" element={<PrintPage />} />
          <Route path="rooms" element={<RoomsPage />} />
          <Route path="hours" element={<HoursPage />} />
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
