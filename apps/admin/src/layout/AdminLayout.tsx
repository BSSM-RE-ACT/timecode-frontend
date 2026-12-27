import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Navigate, Outlet, useLocation } from 'react-router'
import type { IssueRead } from '@timecode/api'
import { LogoMark, cn } from '@timecode/ui'
import { isAdmin, isSuperAdmin, roleLabel, useLogout, useMe } from '../auth'
import type { Term } from '../master/api'
import { currentTerm } from '../master/validate'
import { Snackbar } from '../schedule/Snackbar'
import { sessionFetch } from '../session'
import { oncePerBlock } from '../timetable/week'
import { FontSizeControl } from './FontSizeControl'
import { useFontSize } from './useFontSize'
import { Sidebar } from './Sidebar'

/** 로그인한 관리자만 들어오는 틀: 왼쪽 사이드바(220px) + 본문 */
export function AdminLayout() {
  const me = useMe()
  const location = useLocation()
  const logout = useLogout()
  const [menuOpen, setMenuOpen] = useState(false)
  const fontSize = useFontSize()

  const ready = !!me.data && isAdmin(me.data)
  const term = useQuery({
    queryKey: ['admin', 'terms'],
    queryFn: () => getJson<Term[]>('/api/admin/terms'),
    enabled: ready,
  })
  const warnings = useQuery({
    queryKey: ['admin', 'warnings'],
    // 백엔드 GET /api/warnings (TCB-8). 기간을 안 주면 오늘부터 7일
    queryFn: () => getJson<IssueRead[]>('/api/warnings'),
    enabled: ready,
  })

  if (me.isPending) return <FullScreenMessage>불러오는 중…</FullScreenMessage>
  if (me.isError)
    return (
      <FullScreenMessage>서버에 연결할 수 없어요. 잠시 뒤 다시 시도해 주세요.</FullScreenMessage>
    )
  if (!ready) return <Navigate to="/login" replace state={{ from: location.pathname }} />

  const user = me.data!
  const semester = currentTerm(term.data ?? [])
  const sidebar = (
    <Sidebar
      user={{ name: user.name, roleLabel: roleLabel(user), isSuperAdmin: isSuperAdmin(user) }}
      semester={semester && `${semester.code}학기`}
      warnings={warnings.data && oncePerBlock(warnings.data).length}
      onLogout={() => logout.mutate()}
      onNavigate={() => setMenuOpen(false)}
      footer={<FontSizeControl {...fontSize} />}
    />
  )

  return (
    <div className="min-h-dvh bg-canvas md:flex">
      {/* 데스크톱 사이드바 */}
      <aside className="sticky top-0 hidden h-dvh w-[220px] shrink-0 border-r border-line md:block print:hidden">
        {sidebar}
      </aside>

      {/* 모바일 상단 바 + 서랍 메뉴 */}
      <div className="sticky top-0 z-20 flex h-12 items-center justify-between border-b border-line bg-canvas px-4 md:hidden print:hidden">
        <LogoMark suffix="admin" />
        <button
          type="button"
          aria-label="메뉴 열기"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
          className="rounded-md px-2 py-1 text-sm text-fg-secondary hover:bg-subtle"
        >
          메뉴
        </button>
      </div>
      <div
        className={cn('fixed inset-0 z-30 bg-fg/20 md:hidden', !menuOpen && 'hidden')}
        onClick={() => setMenuOpen(false)}
      />
      <aside
        inert={!menuOpen}
        className={cn(
          'fixed inset-y-0 left-0 z-40 w-[260px] border-r border-line bg-canvas transition-transform md:hidden',
          menuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        {sidebar}
      </aside>

      <main className="min-w-0 flex-1 px-4 pt-6 pb-10 md:px-10 md:pt-7 print:p-0">
        {/* 글자 크기: px 로 적은 크기까지 같이 커지도록 zoom 을 쓴다 */}
        <div style={{ zoom: fontSize.zoom }} className="print:[zoom:1]!">
          <Outlet />
        </div>
      </main>
      <Snackbar />
    </div>
  )
}

async function getJson<T>(url: string): Promise<T> {
  const res = await sessionFetch(url)
  if (!res.ok) throw new Error(`GET ${url} ${res.status}`)
  return res.json()
}

function FullScreenMessage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas text-sm text-fg-muted">
      {children}
    </div>
  )
}
