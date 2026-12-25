/**
 * 로그인 쿠키로 부르는 fetch. access 토큰(15분)이 끝나 401이 오면 한 번 갱신하고 다시 보낸다.
 * 갱신도 안 되면 처음의 401을 그대로 돌려주므로, 부르는 쪽은 "로그인이 끝남"으로 처리하면 된다.
 *
 * 사용자 웹(/api/auth)과 관리자 웹(/api/admin/auth)은 세션이 따로라 각자 하나씩 만든다.
 */
export function createSessionFetch(authBase: string, lockName: string) {
  let refreshing: Promise<Response> | null = null

  /** refresh 토큰은 한 번 쓰면 바뀐다. 동시에 쓰면 뒤엣것이 거절되므로 탭끼리도 한 번에 하나만 보낸다. */
  function refresh(): Promise<Response> {
    const post = () => fetch(`${authBase}/refresh`, { method: 'POST', credentials: 'include' })
    // navigator.locks 는 https·localhost 에서만 있다
    refreshing ??= (navigator.locks ? navigator.locks.request(lockName, post) : post()).finally(
      () => {
        refreshing = null
      },
    )
    return refreshing
  }

  return async function sessionFetch(url: string, init?: RequestInit): Promise<Response> {
    const send = () => fetch(url, { credentials: 'include', ...init })
    const res = await send()
    if (res.status !== 401) return res
    const refreshed = await refresh()
    if (refreshed.ok) return send()
    // 서버 장애로 갱신하지 못한 것은 로그아웃이 아니다
    return refreshed.status >= 500 ? refreshed.clone() : res
  }
}
