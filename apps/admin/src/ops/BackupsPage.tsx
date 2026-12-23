import { useState } from 'react'
import type { OpsBackup } from '@timecode/api'
import { Button } from '@timecode/ui'
import { useBackups, useRestoreTest, useRunBackup } from './api'
import { BackupStatusTag } from './BackupStatusTag'
import { formatDateTime, formatSize } from './format'
import { OpsPage } from './OpsPage'
import { ConfirmModal, QueryView, RowButton, Table, TIME_CELL } from './parts'
import { useToast } from './useToast'

export function BackupsPage() {
  const [toast, showToast] = useToast()
  const [target, setTarget] = useState<OpsBackup | null>(null)
  const backups = useBackups()
  const run = useRunBackup()
  const test = useRestoreTest()
  const busy = !!backups.data?.some(
    (b) => b.status === 'running' || b.restore_test?.status === 'running',
  )

  return (
    <OpsPage
      actions={
        <Button
          size="sm"
          disabled={run.isPending || busy || !backups.data}
          onClick={() =>
            run.mutate(undefined, {
              onSuccess: () => showToast('백업을 시작했어요'),
              onError: (e) => showToast(e.message, false),
            })
          }
        >
          지금 백업
        </Button>
      }
    >
      <QueryView query={backups}>
        {(data) => {
          const latest = data.find((b) => b.status === 'success')
          return (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-fg-secondary">
                {latest
                  ? `마지막 성공 백업 ${formatDateTime(latest.created_at)} · ${formatSize(latest.size)}`
                  : '아직 성공한 백업이 없어요.'}
              </p>
              <Table
                rows={data}
                rowKey={(b) => b.id}
                empty="백업 기록이 없어요."
                minWidth="min-w-[760px]"
                columns={[
                  {
                    head: '시각',
                    cell: (b) => formatDateTime(b.created_at),
                    className: TIME_CELL,
                  },
                  { head: '구분', cell: (b) => (b.kind === 'auto' ? '자동' : '수동') },
                  { head: '크기', cell: (b) => formatSize(b.size) },
                  { head: '결과', cell: (b) => <BackupStatusTag status={b.status} /> },
                  {
                    head: '위치',
                    cell: (b) => b.location ?? '—',
                    className: 'text-fg-secondary break-all',
                  },
                  {
                    head: '복구 테스트',
                    cell: (b) => (
                      <span className="flex items-center gap-2 whitespace-nowrap">
                        <BackupStatusTag status={b.restore_test?.status} />
                        {b.restore_test && (
                          <span className={TIME_CELL}>
                            {formatDateTime(b.restore_test.created_at)}
                          </span>
                        )}
                      </span>
                    ),
                  },
                  {
                    head: '동작',
                    cell: (b) =>
                      b.status === 'success' && (
                        <RowButton
                          disabled={busy}
                          onClick={() => {
                            test.reset()
                            setTarget(b)
                          }}
                        >
                          복구 테스트
                        </RowButton>
                      ),
                  },
                ]}
              />
            </div>
          )
        }}
      </QueryView>
      {target && (
        <ConfirmModal
          title="복구 테스트를 할까요?"
          confirmLabel="테스트 시작"
          pending={test.isPending}
          error={test.error}
          onClose={() => setTarget(null)}
          onConfirm={() =>
            test.mutate(target.id, {
              onSuccess: () => {
                setTarget(null)
                showToast('복구 테스트를 시작했어요')
              },
            })
          }
        >
          <p>
            {formatDateTime(target.created_at)} 백업이 제대로 복구되는지 확인하고 결과를 남겨요.
          </p>
        </ConfirmModal>
      )}
      {toast}
    </OpsPage>
  )
}
