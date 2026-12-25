import { useState } from 'react'
import type { OpsApiToken } from '@timecode/api'
import { AlertBanner, Button } from '@timecode/ui'
import { useMe } from '../auth'
import { useCreateToken, useRevokeToken, useTokens } from './api'
import { formatDateTime, isPast } from './format'
import { OpsPage } from './OpsPage'
import { ConfirmModal, QueryView, RowButton, Table, Tag, TIME_CELL } from './parts'
import { useToast } from './useToast'

export function TokensPage() {
  const [toast, showToast] = useToast()
  const [target, setTarget] = useState<OpsApiToken | null>(null)
  const me = useMe()
  const tokens = useTokens()
  const create = useCreateToken()
  const revoke = useRevokeToken()

  async function copy(token: string) {
    try {
      await navigator.clipboard.writeText(token)
      showToast('토큰을 복사했어요')
    } catch {
      showToast('복사하지 못했어요. 직접 선택해 복사해 주세요.', false)
    }
  }

  return (
    <OpsPage
      actions={
        <Button
          size="sm"
          disabled={create.isPending || !!create.data}
          onClick={() =>
            me.data && create.mutate(me.data.id, { onError: (e) => showToast(e.message, false) })
          }
        >
          토큰 발급
        </Button>
      }
    >
      {create.data && (
        <AlertBanner
          label="안내"
          action={
            <span className="flex gap-3">
              <RowButton tone="brand" onClick={() => copy(create.data.token)}>
                복사
              </RowButton>
              <RowButton onClick={() => create.reset()}>닫기</RowButton>
            </span>
          }
        >
          새 토큰은 지금 한 번만 보여요:{' '}
          <code className="font-mono text-[13px] break-all select-all">{create.data.token}</code>
        </AlertBanner>
      )}
      <QueryView query={tokens}>
        {(data) => (
          <div className="flex flex-col gap-4">
            <Table
              rows={data}
              rowKey={(t) => t.id}
              empty="발급한 토큰이 없어요."
              minWidth="min-w-[640px]"
              columns={[
                { head: '번호', cell: (t) => `#${t.id}`, className: TIME_CELL },
                { head: '발급한 사람', cell: (t) => t.user_name },
                {
                  head: '용도',
                  cell: (t) => (t.scope === 'import' ? '양식 맞추기 MCP' : t.scope),
                },
                { head: '만료', cell: (t) => formatDateTime(t.expires_at), className: TIME_CELL },
                {
                  head: '마지막 사용',
                  cell: (t) => formatDateTime(t.last_used_at),
                  className: TIME_CELL,
                },
                {
                  head: '동작',
                  cell: (t) =>
                    t.revoked_at ? (
                      <Tag tone="muted">폐기됨</Tag>
                    ) : isPast(t.expires_at) ? (
                      <Tag tone="muted">만료됨</Tag>
                    ) : (
                      <RowButton
                        tone="danger"
                        aria-label={`${t.id}번 토큰 폐기`}
                        onClick={() => {
                          revoke.reset()
                          setTarget(t)
                        }}
                      >
                        폐기
                      </RowButton>
                    ),
                },
              ]}
            />
            <p className="text-xs leading-[1.5] text-fg-muted">
              토큰은 엑셀 업로드에만 쓸 수 있고, 발급하고 30일 뒤 만료돼요.
            </p>
          </div>
        )}
      </QueryView>
      {target && (
        <ConfirmModal
          title={`${target.id}번 토큰을 폐기할까요?`}
          confirmLabel="폐기"
          danger
          pending={revoke.isPending}
          error={revoke.error}
          onClose={() => setTarget(null)}
          onConfirm={() =>
            revoke.mutate(target.id, {
              onSuccess: () => {
                // 방금 발급한 토큰이면 안내에 남은 원문도 지운다
                if (create.data?.id === target.id) create.reset()
                setTarget(null)
                showToast('토큰을 폐기했어요')
              },
            })
          }
        >
          <p>이 토큰을 쓰는 연결이 바로 끊기고, 되돌릴 수 없어요.</p>
        </ConfirmModal>
      )}
      {toast}
    </OpsPage>
  )
}
