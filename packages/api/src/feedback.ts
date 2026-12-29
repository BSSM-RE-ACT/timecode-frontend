/** 피드백 (백엔드 app/schemas/feedback.py, TCB-56). 보낸 사람 정보는 없다. */
export type FeedbackKind = 'bug' | 'idea' | 'etc'

export type FeedbackPage =
  'today' | 'weekly' | 'teachers' | 'rooms' | 'compare' | 'ask' | 'free' | 'me' | 'login' | 'other'

/** POST /feedback — 로그인 없이 보낸다 */
export type FeedbackCreate = {
  kind: FeedbackKind
  page: FeedbackPage
  /** 무엇을 하던 중이었는지 */
  situation: string
  /** 생긴 일이나 불편한 점 */
  detail: string
  /** 바라는 모습 */
  expected: string
}

/** GET /admin/feedback?kind=&done=&before_id=&limit= — 최신순 */
export type FeedbackRead = {
  id: number
  kind: FeedbackKind
  page: FeedbackPage
  situation: string | null
  detail: string
  expected: string | null
  done: boolean
  version: number
  created_at: string
}

export const FEEDBACK_KINDS: Record<FeedbackKind, string> = {
  bug: '오류',
  idea: '제안',
  etc: '기타',
}

export const FEEDBACK_PAGES: Record<FeedbackPage, string> = {
  today: '오늘 시간표',
  weekly: '학급 시간표',
  teachers: '선생님 시간표',
  rooms: '교실 시간표',
  compare: '시간표 비교',
  ask: '물어보기',
  free: '빈 시간 찾기',
  me: '내 수업 시간표',
  login: '교사 로그인',
  other: '그 밖·전체',
}
