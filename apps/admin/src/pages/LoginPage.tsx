import { Navigate, useLocation, useSearchParams } from 'react-router'
import { AlertBanner, LogoMark } from '@timecode/ui'
import { isAdmin, useLogin, useLogout, useMe } from '../auth'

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
