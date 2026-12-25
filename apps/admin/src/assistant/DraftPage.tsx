import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import type { AssistantDraft, AssistantDrafts, ChangeValidation } from '@timecode/api'
import { AlertBanner, Button, cn } from '@timecode/ui'
import { errorText } from '../http'
import { Page } from '../layout/Page'
import { TABS } from '../layout/nav'
import { Badge, inputClass as selectClass } from '../master/ui'
import { Validation } from '../pages/changes/Validation'
import { Field, inputClass } from '../pages/changes/fields'
import { request } from '../schedule/http'
import { useScheduleMutation } from '../schedule/queries'
import { showSnackbar } from '../schedule/snackbarStore'
import { useDrafts } from './api'
import { editsOf, INTENTS, toChanges, type Edits } from './draft'

const EXAMPLES = [
  '내일 3교시 김민준 선생님 출장',
  '금요일 6교시 1-2 휴강',
  '1-1 월요일 3교시랑 화요일 5교시 바꿔줘',
  '다음 주 수요일 5~7교시 1학년 진로특강',
]

export function DraftPage() {
  const [text, setText] = useState('')
  const ask = useDrafts()

  function submit() {
    if (!text.trim() || ask.isPending) return
    ask.mutate(text.trim())
  }

  return (
    <Page
      title="AI 도우미"
      description="바뀐 일을 적거나 메신저 글을 붙여넣으면 변경 초안을 만들어요. 확인하고 등록해야 저장돼요."
      tabs={TABS.assistant}
    >
      <form
        className="flex max-w-[720px] flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <Field label="무엇이 바뀌었나요?">
          <textarea
            rows={Math.min(12, Math.max(3, text.split('\n').length))}
            maxLength={3000}
            className={cn(inputClass, 'h-auto resize-y py-2.5')}
            placeholder={EXAMPLES[0]}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // 여러 줄은 Shift+Enter. 한글을 조합하는 중의 Enter 는 글자를 끝내는 키다
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
              e.preventDefault()
              submit()
            }}
          />
        </Field>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                className="rounded border border-line px-2 py-1 text-left text-xs leading-[1.4] text-fg-secondary hover:bg-subtle"
                onClick={() => setText(example)}
              >
                {example}
              </button>
            ))}
          </div>
          <Button type="submit" disabled={!text.trim() || ask.isPending}>
            {ask.isPending ? '읽는 중…' : '초안 만들기'}
          </Button>
        </div>
      </form>

      {ask.error && (
        <AlertBanner tone="error" label="오류">
          {errorText(ask.error)}
        </AlertBanner>
      )}
      {ask.data && <Drafts key={ask.submittedAt} data={ask.data} />}
    </Page>
  )
}

function Drafts({ data }: { data: AssistantDrafts }) {
  /** 등록한 초안의 번호 → 날짜 */
  const [saved, setSaved] = useState<Readonly<Record<number, string>>>({})
  const many = data.items.length > 1

  return (
    <div className="flex max-w-[720px] flex-col gap-8">
      {many && (
        <p className="text-sm text-fg-secondary" role="status">
          초안 {data.items.length}개 · 등록 {Object.keys(saved).length}개
        </p>
      )}
      {data.items.map(({ text, draft }, i) => (
        <div key={i} className="flex flex-col gap-3">
          {many && (
            <p className="border-l-2 border-line-strong pl-3 text-sm text-fg-muted">{text}</p>
          )}
          {saved[i] ? (
            <AlertBanner
              tone="success"
              label="등록"
              action={<Link to={`/assistant/notice?date=${saved[i]}`}>안내문 만들기</Link>}
            >
              변경을 등록했어요.
            </AlertBanner>
          ) : (
            <DraftReview
              draft={draft}
              onSaved={(date) => setSaved((before) => ({ ...before, [i]: date }))}
            />
          )}
        </div>
      ))}
      {data.items.length === 0 && (
        <AlertBanner tone="changed" label="확인">
          변경으로 읽은 줄이 없어요.
        </AlertBanner>
      )}
      {data.skipped.length > 0 && (
        <AlertBanner label="넘긴 줄">
          <ul>
            {data.skipped.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </AlertBanner>
      )}
    </div>
  )
}

type ReviewProps = { draft: AssistantDraft; onSaved: (date: string) => void }

function DraftReview({ draft, onSaved }: ReviewProps) {
  const [edits, setEdits] = useState<Edits>(() => editsOf(draft))
  const patch = (p: Partial<Edits>) => setEdits((e) => ({ ...e, ...p }))
  const { swap } = draft
  const changes = toChanges(draft, edits)
  const ready = !!changes?.length

  const validation = useQuery({
    queryKey: ['admin', 'validate', changes],
    queryFn: () => request<ChangeValidation>('POST', '/api/changes/validate', { changes }),
    enabled: ready,
    staleTime: 0,
    retry: false,
  })
  const save = useScheduleMutation(
    () =>
      swap
        ? request('POST', '/api/changes/swap', { ...swap.swap, memo: edits.memo.trim() || null })
        : request('POST', '/api/changes/batch', { changes }),
    () => {
      showSnackbar(swap ? '교체를 등록했어요' : `변경 ${changes?.length}건을 등록했어요`)
      onSaved(swap?.swap.source.date ?? changes![0]!.date)
    },
  )
  const blocked =
    save.isPending || (!swap && (!ready || validation.isFetching || !validation.data?.ok))

  return (
    <section className="flex max-w-[720px] flex-col gap-5" aria-label="AI 초안">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[17px] leading-[1.4] font-bold tracking-[-0.01em]">
          {INTENTS[draft.intent]}
        </h2>
        <Badge>AI 초안 · 저장 전</Badge>
      </div>

      {draft.understood.length > 0 && (
        <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {draft.understood.map((u, i) => (
            <div key={i} className="flex gap-2">
              <dt className="text-fg-muted">{u.label}</dt>
              <dd className={u.value ? 'text-fg' : 'text-cancel-fg'}>
                {u.value ?? `${u.text} (못 찾음)`}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {draft.questions.map((q) => (
        <AlertBanner key={q} tone="changed" label="확인">
          {q}
        </AlertBanner>
      ))}
      {draft.notes.map((n) => (
        <AlertBanner key={n} label="참고">
          {n}
        </AlertBanner>
      ))}

      {swap && (
        <p className="border-y border-line py-3 text-sm leading-[1.6]">
          {swap.source_label} <span aria-label="와 교체">↔</span> {swap.target_label}
        </p>
      )}
      {draft.changes.length > 0 && (
        <ul className="border-t border-line">
          {draft.changes.map(({ label, change, candidates }, i) => {
            const removed = edits.removed.has(i)
            return (
              <li
                key={i}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3 text-sm"
              >
                <label className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={!removed}
                    onChange={() => {
                      const next = new Set(edits.removed)
                      if (removed) next.delete(i)
                      else next.add(i)
                      patch({ removed: next })
                    }}
                  />
                  <span className={removed ? 'text-fg-muted line-through' : ''}>{label}</span>
                </label>
                {change.type === 'substitute' && (
                  <select
                    aria-label={`${label} 대신할 교사`}
                    className={cn(selectClass, 'h-9 w-full sm:w-64')}
                    disabled={removed}
                    value={edits.teachers[i] ?? ''}
                    onChange={(e) =>
                      patch({ teachers: { ...edits.teachers, [i]: Number(e.target.value) } })
                    }
                  >
                    <option value="" disabled>
                      {candidates.length ? '대신할 교사 고르기' : '비어 있는 교사 없음'}
                    </option>
                    {candidates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {[t.name, t.subjects.join('·'), `그날 ${t.day_hours}시간`]
                          .filter(Boolean)
                          .join(' · ')}
                      </option>
                    ))}
                    {/* 문장에서 직접 말한 교사가 그 시간에 수업이 있는 경우 */}
                    {change.new_teacher_id &&
                      !candidates.some((t) => t.id === change.new_teacher_id) && (
                        <option value={change.new_teacher_id}>말한 교사 (수업 있음)</option>
                      )}
                  </select>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {(swap || draft.changes.length > 0) && (
        <>
          <Field label="사유 (선택, 로그인한 교직원만 보여요)">
            <input
              className={inputClass}
              maxLength={200}
              value={edits.memo}
              onChange={(e) => patch({ memo: e.target.value })}
            />
          </Field>
          {!swap && (
            <Validation
              ready={ready}
              isPending={validation.isFetching}
              error={validation.error}
              data={validation.data}
            />
          )}
          {save.error && (
            <AlertBanner tone="error" label="오류">
              {save.error.message}
            </AlertBanner>
          )}
          <div className="flex justify-end">
            <Button disabled={blocked} onClick={() => save.mutate(undefined)}>
              {save.isPending ? '등록 중…' : '확인하고 등록'}
            </Button>
          </div>
        </>
      )}
    </section>
  )
}
