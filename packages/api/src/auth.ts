/** GET /api/auth/me, /api/admin/auth/me 응답 */
export type Me = {
  id: number
  email: string
  name: string
  roles: string[]
}

/** 첫 로그인 개인정보 수집·이용 동의 항목 (명세 10장). 사용자 웹과 관리자 웹이 같은 문구를 쓴다. */
export const CONSENT_ITEMS = [
  ['목적', '교직원 확인, 권한 관리, 접속 기록 확인'],
  ['항목', '이름, 이메일, 구글 계정 식별값, 로그인 기록(시각·IP·브라우저)'],
  ['보관 기간', '계정 정보는 교직원 명단에 있는 동안, 로그인 기록은 90일'],
] as const
