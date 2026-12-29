import { useState } from 'react'
import { FEEDBACK_KINDS, FEEDBACK_PAGES, type FeedbackRead } from '@timecode/api'
import { Button, cn } from '@timecode/ui'
import { Page } from '../layout/Page'
import { formatDateTime } from '../ops/format'
import { ConfirmModal, FIELD, QueryView, RowButton, Tag } from '../ops/parts'
import { useToast } from '../ops/useToast'
import { useDeleteFeedback, useFeedback, useSetDone, type FeedbackFilter } from './api'

/** 학생·교사 웹에서 온 피드백 (TCF-56). 보낸 사람은 저장하지 않으므로 알 수 없다. */
export function FeedbackPage() {
  const [filter, setFilter] = useState<FeedbackFilter>({ kind: '', done: 'false' })
  const [deleting, setDeleting] = useState<FeedbackRead | null>(null)
  const [toast, showToast] = useToast()
  const list = useFeedback(filter)
  const setDone = useSetDone()
  const remove = useDeleteFeedback()
  const bind = (name: keyof FeedbackFilter) => ({
    className: FIELD,
    value: filter[name],
    onChange: (e: { target: { value: string } }) =>
      setFilter((f) => ({ ...f, [name]: e.target.value })),
  })

  return (
    <Page title="피드백" description="학생·교사 웹에서 익명으로 보낸 내용이에요">
      <div className="flex flex-wrap items-center gap-2" role="search">
        <select aria-label="처리 상태" {...bind('done')}>
          <option value="false">확인할 것</option>
          <option value="true">처리함</option>
          <option value="">모두</option>
        </select>
        <select aria-label="종류" {...bind('kind')}>
          <option value="">모든 종류</option>
          {Object.entries(FEEDBACK_KINDS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <QueryView query={list}>
        {({ pages }) => {
          const items = pages.flat()
          if (items.length === 0)
            return (
              <p className="border-y border-line py-6 text-sm text-fg-muted">
                조건에 맞는 피드백이 없어요.
              </p>
            )
          return (
            <ul className="border-t border-line">
              {items.map((item) => (
                <Item
                  key={item.id}
                  item={item}
                  pending={setDone.isPending}
                  onToggle={() =>
                    setDone.mutate(item, {
                      onSuccess: () =>
                        showToast(item.done ? '확인할 것으로 되돌렸어요' : '처리함으로 옮겼어요'),
                      onError: (e) => showToast(e.message, false),
                    })
                  }
                  onDelete={() => {
                    remove.reset()
                    setDeleting(item)
                  }}
                />
              ))}
            </ul>
          )
        }}
      </QueryView>
      {list.isFetchNextPageError && (
        <p role="alert" className="text-sm text-cancel-fg">
          더 불러오지 못했어요. 다시 시도해 주세요.
        </p>
      )}
      {list.hasNextPage && (
        <Button
          variant="secondary"
          size="sm"
          className="self-center"
          disabled={list.isFetchingNextPage}
          onClick={() => list.fetchNextPage()}
        >
          {list.isFetchingNextPage ? '불러오는 중…' : '더 보기'}
        </Button>
      )}

      {deleting && (
        <ConfirmModal
          title="피드백을 지울까요?"
          confirmLabel="지우기"
          danger
          pending={remove.isPending}
          error={remove.error}
          onClose={() => setDeleting(null)}
          onConfirm={() =>
            remove.mutate(deleting, {
              onSuccess: () => {
                setDeleting(null)
                showToast('피드백을 지웠어요')
              },
            })
          }
        >
          <p>되돌릴 수 없어요. 이름 같은 개인정보가 적혀 있을 때 지워 주세요.</p>
        </ConfirmModal>
      )}
      {toast}
    </Page>
  )
}

type ItemProps = {
  item: FeedbackRead
  pending: boolean
  onToggle: () => void
  onDelete: () => void
}

function Item({ item, pending, onToggle, onDelete }: ItemProps) {
  const answers = [
    ['하던 일', item.situation],
    [item.kind === 'bug' ? '생긴 문제' : item.kind === 'idea' ? '불편한 점' : '내용', item.detail],
    [item.kind === 'bug' ? '맞는 모습' : '바라는 점', item.expected],
  ].filter(([, text]) => text)
  return (
    <li className="flex flex-col gap-3 border-b border-line py-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Tag tone={item.kind === 'bug' ? 'error' : 'default'}>{FEEDBACK_KINDS[item.kind]}</Tag>
        <span className="text-sm font-medium">{FEEDBACK_PAGES[item.page] ?? item.page}</span>
        <span className="font-mono text-[13px] text-fg-secondary">
          {formatDateTime(item.created_at)}
        </span>
        <span className="ml-auto flex gap-3">
          <RowButton tone="brand" disabled={pending} onClick={onToggle}>
            {item.done ? '되돌리기' : '처리함'}
          </RowButton>
          <RowButton tone="danger" onClick={onDelete}>
            지우기
          </RowButton>
        </span>
      </div>
      <dl className={cn('flex flex-col gap-2 text-sm leading-[1.6]', item.done && 'text-fg-muted')}>
        {answers.map(([term, text]) => (
          <div key={term} className="grid gap-x-4 sm:grid-cols-[72px_minmax(0,1fr)]">
            <dt className="text-[13px] leading-[1.8] text-fg-muted">{term}</dt>
            <dd className="break-words whitespace-pre-wrap">{text}</dd>
          </div>
        ))}
      </dl>
    </li>
  )
}
