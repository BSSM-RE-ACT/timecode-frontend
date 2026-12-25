import { createSessionFetch } from '@timecode/api'

/** 관리자 세션으로 부르는 fetch. 401이면 한 번 갱신하고 다시 보낸다. */
export const sessionFetch = createSessionFetch('/api/admin/auth', 'timecode-admin-refresh')

/** 화면은 있지만 백엔드에 아직 없는 API (TCB-16·TCB-40). FastAPI는 없는 주소에 이 문구로 답한다. */
export function notReadyText(status: number, detail: unknown): string | null {
  const missing =
    (status === 404 && detail === 'Not Found') ||
    (status === 405 && detail === 'Method Not Allowed')
  return missing ? '아직 준비 중인 기능이에요.' : null
}
