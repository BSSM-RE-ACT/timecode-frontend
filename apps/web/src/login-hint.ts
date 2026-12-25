/**
 * 이 브라우저에서 교직원 로그인을 시작한 적이 있는지. 개인정보는 담지 않는다.
 * 로그인 쿠키는 스크립트에서 볼 수 없어서, 이 표시가 없으면(학생) 로그인 확인 요청을 아예 보내지 않는다.
 */
const KEY = 'timecode.staff-login'

export function hasLoginHint() {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function setLoginHint(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    // 저장소를 쓸 수 없으면 로그인 화면에서만 로그인 상태를 확인한다.
  }
}
