import type { CSSProperties } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, Navigate, Outlet, useLocation } from 'react-router'
import type { IssueRead } from '@timecode/api'
import { LogoMark } from '@timecode/ui'
import { isAdmin, isSuperAdmin, roleLabel, useLogout, useMe } from '../auth'
import type { Term } from '../master/api'
import { currentTerm } from '../master/validate'
import { Snackbar } from '../schedule/Snackbar'
import { sessionFetch } from '../session'
import { oncePerBlock } from '../timetable/week'
import { FontSizeControl } from './FontSizeControl'
import { MenuDrawer } from './MenuDrawer'
import { useFontSize } from './useFontSize'
import { Sidebar } from './Sidebar'

/** 로그인한 관리자만 들어오는 틀: 상단 바(햄버거 → 서랍 메뉴) + 본문 */
export function AdminLayout() {
  const me = useMe()
  const location = useLocation()
  const logout = useLogout()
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
  const warningCount = warnings.data && oncePerBlock(warnings.data).length

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="sticky top-0 z-40 flex h-12 items-center gap-2 border-b border-line bg-canvas px-2 md:px-8 print:hidden">
        <MenuDrawer>
          <Sidebar
            user={{
              name: user.name,
              roleLabel: roleLabel(user),
              isSuperAdmin: isSuperAdmin(user),
            }}
            semester={semester && `${semester.code}학기`}
            warnings={warningCount}
            onLogout={() => logout.mutate()}
            footer={<FontSizeControl {...fontSize} />}
          />
        </MenuDrawer>
        <Link to="/" aria-label="첫 화면으로">
          <LogoMark suffix="admin" />
        </Link>
        {/* 메뉴를 열지 않아도 확인할 경고가 있는지 보이게 */}
        {!!warningCount && (
          <Link
            to="/history"
            className="ml-auto rounded-md px-2 py-1 text-[13px] text-changed-fg hover:bg-subtle"
          >
            경고 <span className="font-mono">{warningCount}</span>
          </Link>
        )}
      </header>

      <main className="px-4 pt-6 pb-10 md:px-10 md:pt-7 print:p-0">
        {/* 글자 크기: px 로 적은 크기까지 같이 커지도록 zoom 을 쓴다.
            --topbar 는 본문에서 위에 붙는 줄이 상단 바 바로 아래에 오게 하는 값 */}
        <div
          style={{ zoom: fontSize.zoom, '--topbar': `${48 / fontSize.zoom}px` } as CSSProperties}
          className="print:[zoom:1]!"
        >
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
