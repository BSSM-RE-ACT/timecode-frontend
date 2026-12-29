import { useEffect, useId, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router'
import {
  FEEDBACK_KINDS,
  FEEDBACK_PAGES,
  type FeedbackKind,
  type FeedbackPage as PageKey,
} from '@timecode/api'
import { AlertBanner, Button, cn } from '@timecode/ui'
import {
  answerProblem,
  MAX_LENGTH,
  pageFromPath,
  QUESTIONS,
  sendFeedback,
  toBody,
  type FeedbackDraft,
} from '../feedback'

const KIND_HINTS: Record<FeedbackKind, string> = {
  bug: '잘못 나오거나 안 돼요',
  idea: '이렇게 바꾸면 좋겠어요',
  etc: '칭찬이나 다른 이야기',
}

/** 피드백 보내기 (TCF-56). 종류에 맞는 질문을 하나씩 물어 자세히 쓰도록 돕는다. */
export function FeedbackPage() {
  const from = (useLocation().state as { from?: string } | null)?.from
  const [draft, setDraft] = useState<FeedbackDraft>(() => empty(pageFromPath(from)))
  const [tried, setTried] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const send = useMutation({ mutationFn: sendFeedback })
  const { kind } = draft
  const questions = kind ? QUESTIONS[kind] : []
  const left = questions.filter((q) => answerProblem(draft[q.key])).length
  const written = !send.isSuccess && [draft.situation, draft.detail, draft.expected].some(Boolean)

  // 다른 화면 맨 아래 링크로 들어오므로 위에서부터 보여 준다
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  // 쓰던 중에 새로고침하거나 창을 닫으면 먼저 물어본다
  useEffect(() => {
    if (!written) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [written])

  function submit() {
    if (!kind || send.isPending) return
    setTried(true)
    const first = questions.find((q) => answerProblem(draft[q.key]))
    if (first) form.current?.querySelector<HTMLElement>(`[name="${first.key}"]`)?.focus()
    else send.mutate(toBody(draft, kind))
  }

  if (send.isSuccess)
    return (
      <section
        role="status"
        className="mt-4 flex min-h-[320px] w-full max-w-[560px] flex-col items-center justify-center gap-3 rounded-xl border border-line bg-surface p-5 text-center md:mx-auto md:mt-0"
      >
        <h1 className="text-lg font-bold">잘 받았어요. 고마워요!</h1>
        <p className="text-sm text-fg-secondary">자세히 적어 주신 내용은 관리자가 확인할게요.</p>
        <div className="mt-2 flex gap-2">
          <Button
            variant="secondary"
            className="h-11"
            onClick={() => {
              setDraft(empty('other'))
              setTried(false)
              send.reset()
            }}
          >
            하나 더 보내기
          </Button>
          <Link
            to={from ?? '/weekly'}
            className="flex h-11 items-center rounded-md bg-brand-500 px-4 text-sm font-medium text-white hover:bg-brand-600"
          >
            시간표로 돌아가기
          </Link>
        </div>
      </section>
    )

  return (
    <section className="mt-4 flex w-full max-w-[560px] flex-col gap-6 md:mx-auto md:mt-0">
      <div>
        <h1 className="text-xl font-bold tracking-[-0.01em] md:text-2xl">피드백 보내기</h1>
        <p className="mt-1.5 text-sm leading-[1.5] text-fg-secondary">
          로그인 없이 보내고, 누가 보냈는지 저장하지 않아요. 이름·연락처·학번은 적지 말아 주세요.
        </p>
      </div>

      <form
        ref={form}
        noValidate
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <fieldset>
          <legend className="mb-2.5 text-sm font-medium">어떤 피드백인가요?</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(FEEDBACK_KINDS) as FeedbackKind[]).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={kind === value}
                onClick={() => {
                  setDraft((d) => ({ ...d, kind: value }))
                  setTried(false)
                }}
                className={cn(
                  'flex min-h-14 cursor-pointer flex-col items-start justify-center rounded-md border px-3.5 py-2 text-left',
                  kind === value
                    ? 'border-brand-500 bg-brand-50 text-brand-600'
                    : 'border-line-strong hover:bg-subtle',
                )}
              >
                <span className="text-sm font-medium">{FEEDBACK_KINDS[value]}</span>
                <span className="text-xs text-fg-secondary">{KIND_HINTS[value]}</span>
              </button>
            ))}
          </div>
        </fieldset>

        {kind && (
          <>
            <label className="flex flex-col gap-2 text-sm font-medium">
              어느 화면에 대한 건가요?
              <select
                className="h-11 rounded-md border border-line-strong bg-surface px-3 text-base font-normal md:text-sm"
                value={draft.page}
                onChange={(e) => setDraft((d) => ({ ...d, page: e.target.value as PageKey }))}
              >
                {Object.entries(FEEDBACK_PAGES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            {questions.map(({ key, ...question }) => (
              <Question
                key={key}
                {...question}
                name={key}
                value={draft[key]}
                showProblem={tried}
                onChange={(text) => setDraft((d) => ({ ...d, [key]: text }))}
              />
            ))}

            {send.error && (
              <AlertBanner tone="error" label="오류">
                {send.error.message}
              </AlertBanner>
            )}
            <div className="flex flex-col gap-2">
              <Button type="submit" className="h-12 w-full" disabled={send.isPending}>
                {send.isPending ? '보내는 중…' : '보내기'}
              </Button>
              <p className="text-center text-xs text-fg-muted" aria-live="polite">
                {left > 0 ? `질문 ${left}개를 더 채우면 보낼 수 있어요` : '이제 보낼 수 있어요'}
              </p>
            </div>
          </>
        )}
      </form>
    </section>
  )
}

const empty = (page: PageKey): FeedbackDraft => ({
  kind: null,
  page,
  situation: '',
  detail: '',
  expected: '',
})

type QuestionProps = {
  name: string
  label: string
  hint: string
  example: string
  value: string
  showProblem: boolean
  onChange: (text: string) => void
}

function Question({ name, label, hint, example, value, showProblem, onChange }: QuestionProps) {
  const id = useId()
  const [left, setLeft] = useState(false)
  const problem = answerProblem(value)
  // 쓰는 중에는 재촉하지 않고, 칸을 벗어났거나 보내기를 누른 뒤에 알려 준다
  const warn = problem && (showProblem || (left && value.trim() !== ''))
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <p id={`${id}-hint`} className="-mt-1 text-[13px] leading-[1.5] text-fg-secondary">
        {hint}
      </p>
      <textarea
        id={id}
        name={name}
        rows={3}
        maxLength={MAX_LENGTH}
        placeholder={example}
        aria-required="true"
        aria-invalid={!!warn}
        aria-describedby={`${id}-hint ${id}-status`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setLeft(true)}
        className={cn(
          'field-sizing-content min-h-24 w-full resize-y rounded-md border bg-canvas px-3 py-2.5 text-base leading-[1.5] placeholder:text-fg-muted md:text-sm',
          warn ? 'border-cancel-fg' : 'border-line-strong',
        )}
      />
      <div className="flex justify-between gap-3 text-xs">
        <p
          id={`${id}-status`}
          className={warn ? 'text-cancel-fg' : problem ? 'text-fg-muted' : 'text-success-fg'}
        >
          {warn ? problem : problem ? '10자 이상 적어 주세요.' : '좋아요, 충분해요.'}
        </p>
        <span className="shrink-0 text-fg-muted">
          {value.length}/{MAX_LENGTH}
        </span>
      </div>
    </div>
  )
}
