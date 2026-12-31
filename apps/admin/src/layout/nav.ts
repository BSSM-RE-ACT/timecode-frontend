export type NavItem = {
  to: string
  label: string
  /** 주소가 똑같을 때만 고른 것으로 표시 */
  end?: boolean
  /** 미해결 경고 수 등 오른쪽 숫자 */
  badge?: 'warnings'
  /** super_admin 에게만 보임 */
  superAdminOnly?: boolean
}

export type NavGroup = { label: string; items: NavItem[] }

/** 사이드바 메뉴 (Figma 04 ADMIN 화면). 교체 요청은 기능 제외(11/17 결정)라 넣지 않는다. */
export const NAV: NavGroup[] = [
  {
    label: '시간표',
    items: [
      { to: '/', label: '오늘', end: true },
      { to: '/timetable', label: '3단 보기' },
      { to: '/changes', label: '시간표 변경' },
      { to: '/plan', label: '새 학기 시간표' },
      { to: '/assistant', label: 'AI 도우미' },
    ],
  },
  {
    label: '데이터',
    items: [
      { to: '/upload', label: '엑셀 업로드' },
      { to: '/master', label: '기준 데이터' },
      { to: '/history', label: '이력·경고', badge: 'warnings' },
    ],
  },
  {
    label: '관리',
    items: [
      { to: '/feedback', label: '피드백' },
      { to: '/ops', label: '운영', superAdminOnly: true },
    ],
  },
]

export type Tab = { to: string; label: string; end?: boolean }

/** 화면 안 밑줄 탭 */
export const TABS = {
  timetable: [
    { to: '/timetable', label: '3단 보기', end: true },
    { to: '/timetable/swap', label: '교체 도우미' },
    { to: '/timetable/rooms', label: '특별실' },
    { to: '/timetable/hours', label: '시수 통계' },
    { to: '/timetable/print', label: '인쇄' },
  ],
  changes: [
    { to: '/changes', label: '전체 시간표', end: true },
    { to: '/changes/teacher', label: '교사별 결보강' },
    { to: '/changes/afterschool', label: '방과후' },
    { to: '/changes/days', label: '휴일·교시표' },
  ],
  assistant: [
    { to: '/assistant', label: '말로 변경 등록', end: true },
    { to: '/assistant/sheet', label: '엑셀 양식 맞추기' },
    { to: '/assistant/notice', label: '변경 안내문' },
  ],
  master: [
    { to: '/master/staff', label: '교직원' },
    { to: '/master/rooms', label: '교실' },
    { to: '/master/groups', label: '학급' },
    { to: '/master/afterschool', label: '방과후 강좌' },
    { to: '/master/subjects', label: '과목' },
    { to: '/master/periods', label: '교시표 · 휴일' },
    { to: '/master/terms', label: '학기' },
  ],
  ops: [
    { to: '/ops/status', label: '서버 상태' },
    { to: '/ops/logins', label: '로그인 기록' },
    { to: '/ops/tokens', label: 'API 토큰' },
    { to: '/ops/backups', label: '백업' },
    { to: '/ops/notifications', label: '알림' },
    { to: '/ops/audit', label: '감사 로그' },
  ],
} satisfies Record<string, Tab[]>
