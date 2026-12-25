import { Navigate, useLocation, useSearchParams } from 'react-router'
import { AlertBanner, Button, LogoMark } from '@timecode/ui'
import { isAdmin, useConsent, useLogin, useLogout, useMe } from '../auth'

/** 백엔드 콜백이 ?error= 로 돌려보낼 때의 문구 */
const ERROR_TEXT: Record<string, string> = {
  forbidden: '관리자 권한이 없는 계정이에요.',
  not_in_roster: '교직원 명단에 없는 계정이에요. 교무부에 문의해 주세요.',
  domain: '@bssm.hs.kr 학교 계정으로만 로그인할 수 있어요.',
}

export function LoginPage() {
  const me = useMe()
  const login = useLogin()
  const logout = useLogout()
  const [params] = useSearchParams()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'

  if (me.data && isAdmin(me.data)) return <Navigate to={from} replace />
  if (params.get('consent') && !me.data) return <ConsentForm />

  const noPermission = !!me.data && !isAdmin(me.data)
  const errorCode = params.get('error')
  const error = noPermission
    ? ERROR_TEXT.forbidden
    : errorCode
      ? (ERROR_TEXT[errorCode] ?? '로그인하지 못했어요. 다시 시도해 주세요.')
      : login.isError
        ? '로그인하지 못했어요. 다시 시도해 주세요.'
        : null

  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-4">
      <div className="flex w-full max-w-[360px] flex-col gap-4">
        <LogoMark suffix="admin" />
        <h1 className="text-2xl leading-[1.35] font-bold tracking-[-0.01em] text-fg">
          교무부 관리자
        </h1>
        <p className="text-sm leading-[1.5] text-fg-secondary">
          관리자로 지정된 학교 구글 계정만 들어올 수 있어요. 일반 교사 로그인과 세션이 분리돼요.
        </p>
        <button
          type="button"
          onClick={() => (noPermission ? logout.mutate() : login.mutate())}
          disabled={login.isPending || logout.isPending}
          className="flex h-11 w-full items-center justify-center gap-2.5 rounded-md border border-line-strong text-sm leading-[1.5] font-medium transition hover:bg-subtle disabled:opacity-50"
        >
          <span className="text-fg-secondary">G</span>
          <span className="text-fg">
            {noPermission ? '다른 계정으로 로그인' : '@bssm.hs.kr 계정으로 계속'}
          </span>
        </button>
        {error && (
          <AlertBanner tone="error" label="오류">
            {error}
          </AlertBanner>
        )}
      </div>
    </main>
  )
}

/** 첫 로그인: 개인정보 수집·이용 동의 (명세 10장) */
function ConsentForm() {
  const consent = useConsent()
  const login = useLogin()
  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-4">
      <div className="flex w-full max-w-[360px] flex-col gap-4">
        <LogoMark suffix="admin" />
        <h1 className="text-2xl leading-[1.35] font-bold tracking-[-0.01em] text-fg">
          개인정보 수집·이용 동의
        </h1>
        <p className="text-sm leading-[1.5] text-fg-secondary">
          처음 로그인할 때 한 번만 확인해요. 동의하지 않으면 로그인할 수 없어요.
        </p>
        <dl className="flex flex-col gap-3 border-y border-line py-4 text-sm leading-[1.5]">
          {CONSENT_ITEMS.map(([term, text]) => (
            <div key={term}>
              <dt className="text-[13px] text-fg-muted">{term}</dt>
              <dd className="text-fg">{text}</dd>
            </div>
          ))}
        </dl>
        <Button disabled={consent.isPending} onClick={() => consent.mutate()}>
          {consent.isPending ? '처리 중…' : '동의하고 계속'}
        </Button>
        {consent.isError && (
          <AlertBanner
            tone="error"
            label="오류"
            action={
              <button
                type="button"
                className="text-[13px] font-medium whitespace-nowrap hover:underline"
                onClick={() => login.mutate()}
              >
                다시 로그인
              </button>
            }
          >
            {consent.error.message}
          </AlertBanner>
        )}
      </div>
    </main>
  )
}

const CONSENT_ITEMS = [
  ['목적', '교직원 확인, 권한 관리, 접속 기록 확인'],
  ['항목', '이름, 이메일, 구글 계정 식별값, 로그인 기록(시각·IP·브라우저)'],
  ['보관 기간', '계정 정보는 교직원 명단에 있는 동안, 로그인 기록은 90일'],
] as const
