/**
 * 로그인 쿠키로 부르는 fetch. access 토큰(15분)이 끝나 401이 오면 한 번 갱신하고 다시 보낸다.
 * 갱신도 안 되면 처음의 401을 그대로 돌려주므로, 부르는 쪽은 "로그인이 끝남"으로 처리하면 된다.
 */
export async function sessionFetch(url: string, init?: RequestInit): Promise<Response> {
  const send = () => fetch(url, { credentials: 'include', ...init })
  const res = await send()
  if (res.status !== 401) return res
  const refreshed = await refresh()
  if (refreshed.ok) return send()
  // 서버 장애로 갱신하지 못한 것은 로그아웃이 아니다
  return refreshed.status >= 500 ? refreshed.clone() : res
}

let refreshing: Promise<Response> | null = null

/** refresh 토큰은 한 번 쓰면 바뀐다. 동시에 쓰면 뒤엣것이 거절되므로 탭끼리도 한 번에 하나만 보낸다. */
function refresh(): Promise<Response> {
  const post = () => fetch('/api/admin/auth/refresh', { method: 'POST', credentials: 'include' })
  // navigator.locks 는 https·localhost 에서만 있다
  refreshing ??= (
    navigator.locks ? navigator.locks.request('timecode-admin-refresh', post) : post()
  ).finally(() => {
    refreshing = null
  })
  return refreshing
}

/** 화면은 있지만 백엔드에 아직 없는 API (TCB-16·TCB-40). FastAPI는 없는 주소에 이 문구로 답한다. */
export function notReadyText(status: number, detail: unknown): string | null {
  const missing =
    (status === 404 && detail === 'Not Found') ||
    (status === 405 && detail === 'Method Not Allowed')
  return missing ? '아직 준비 중인 기능이에요.' : null
}
