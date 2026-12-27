import type { ReactNode } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { CONSENT_ITEMS, type Me } from '@timecode/api'
import { AlertBanner, Button } from '@timecode/ui'
import { useConsent, useLogin, useLogout, useMe } from '../auth'

/** 백엔드 콜백이 ?error= 로 돌려보낼 때의 문구 */
const ERROR_TEXT: Record<string, string> = {
  not_in_roster: '교직원 명단에 없는 계정이에요. 교무부에 문의해 주세요.',
  domain: '@bssm.hs.kr 학교 계정으로만 로그인할 수 있어요.',
}
const BENEFITS = [
  ['내 수업', '이번 주 수업과 공강을 한 화면에'],
  ['빈 시간 찾기', '교시마다 공강인 선생님과 빈 특별실'],
  ['바뀐 수업', '내 수업이 바뀌면 바로 표시'],
]
const LOGIN_FAILED = '로그인하지 못했어요. 다시 시도해 주세요.'

/** 교직원 로그인 (TCF-39). 로그인한 뒤에는 내 계정과 로그아웃을 보여준다. */
export function TeacherLoginPage() {
  const me = useMe({ always: true })
  const login = useLogin()
  const [params] = useSearchParams()

  if (me.data) return params.size > 0 ? <Navigate to="/" replace /> : <Account me={me.data} />
  if (params.get('consent')) return <ConsentForm />

  const errorCode = params.get('error')
  const error = errorCode
    ? (ERROR_TEXT[errorCode] ?? LOGIN_FAILED)
    : login.isError
      ? LOGIN_FAILED
      : null

  return (
    <Panel title="선생님 로그인">
      <p className="text-sm leading-[1.5] text-fg-secondary">
        교직원 명단에 있는 학교 구글 계정만 로그인할 수 있어요. 학생은 로그인 없이 시간표를 볼 수
        있어요.
      </p>
      <ul className="flex flex-col gap-2">
        {BENEFITS.map(([name, text]) => (
          <li key={name} className="rounded-lg bg-subtle px-3.5 py-3">
            <p className="text-sm leading-[1.5] font-medium">{name}</p>
            <p className="text-xs leading-[1.4] text-fg-secondary">{text}</p>
          </li>
        ))}
      </ul>
      {error && (
        <AlertBanner tone="error" label="오류">
          {error}
        </AlertBanner>
      )}
      <Button
        variant="secondary"
        className="h-11 w-full gap-2.5"
        disabled={login.isPending}
        onClick={() => login.mutate()}
      >
        <span className="text-fg-secondary">G</span>
        @bssm.hs.kr 계정으로 계속
      </Button>
    </Panel>
  )
}

function Account({ me }: { me: Me }) {
  const logout = useLogout()
  return (
    <Panel title="내 계정">
      <div className="border-y border-line py-4 text-sm leading-[1.5]">
        {/* 명단에 없는 루트 관리자는 이름 자리에도 이메일이 온다 */}
        {me.name !== me.email && <p className="font-medium text-fg">{me.name}</p>}
        <p className="break-all text-fg-secondary">{me.email}</p>
      </div>
      <Link
        to="/teacher/me"
        className="flex min-h-11 items-center justify-center rounded-md bg-brand-500 px-4 text-sm font-medium text-surface hover:bg-brand-600"
      >
        내 수업 시간표
      </Link>
      <Link
        to="/free"
        className="flex min-h-11 items-center justify-center rounded-md border border-line-strong px-4 text-sm font-medium hover:bg-subtle"
      >
        빈 시간 찾기
      </Link>
      <Button
        variant="secondary"
        className="h-11"
        disabled={logout.isPending}
        onClick={() => logout.mutate()}
      >
        로그아웃
      </Button>
      {logout.error && (
        <AlertBanner tone="error" label="오류">
          {logout.error.message}
        </AlertBanner>
      )}
    </Panel>
  )
}

/** 첫 로그인: 개인정보 수집·이용 동의 (명세 10장) */
function ConsentForm() {
  const consent = useConsent()
  const login = useLogin()
  return (
    <Panel title="개인정보 수집·이용 동의">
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
      <Button className="h-11" disabled={consent.isPending} onClick={() => consent.mutate()}>
        {consent.isPending ? '처리 중…' : '동의하고 계속'}
      </Button>
      {consent.error && (
        <AlertBanner
          tone="error"
          label="오류"
          action={
            <button
              type="button"
              className="min-h-11 cursor-pointer text-[13px] font-medium whitespace-nowrap hover:underline md:min-h-0"
              onClick={() => login.mutate()}
            >
              다시 로그인
            </button>
          }
        >
          {consent.error.message}
        </AlertBanner>
      )}
    </Panel>
  )
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mx-auto mt-8 flex w-full max-w-[360px] flex-col gap-4 md:mt-0">
      <h1 className="text-xl font-bold tracking-[-0.01em] md:text-2xl">{title}</h1>
      {children}
    </section>
  )
}
