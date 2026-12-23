import { useState } from 'react'
import { Button } from '@timecode/ui'
import { useMaintenance, useSetMaintenance } from './api'
import { ConfirmModal, FIELD } from './parts'

const DEFAULT_MESSAGE = '점검 중이에요. 시간표는 계속 볼 수 있어요.'

export function MaintenanceButton({ onDone }: { onDone: (text: string) => void }) {
  const maintenance = useMaintenance()
  const save = useSetMaintenance()
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState(DEFAULT_MESSAGE)

  if (!maintenance.data) return null
  const { enabled } = maintenance.data

  function start() {
    save.reset()
    setMessage(maintenance.data?.message || DEFAULT_MESSAGE)
    setOpen(true)
  }

  function submit() {
    save.mutate(
      { enabled: !enabled, message: message.trim() },
      {
        onSuccess: () => {
          setOpen(false)
          onDone(enabled ? '점검 모드를 껐어요' : '점검 모드를 켰어요')
        },
      },
    )
  }

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        className={enabled ? undefined : 'text-cancel-fg!'}
        onClick={start}
      >
        {enabled ? '점검 모드 끄기' : '점검 모드 켜기'}
      </Button>
      {open && (
        <ConfirmModal
          title={enabled ? '점검 모드를 끌까요?' : '점검 모드를 켤까요?'}
          confirmLabel={enabled ? '끄기' : '켜기'}
          danger={!enabled}
          pending={save.isPending}
          error={save.error}
          onConfirm={submit}
          onClose={() => setOpen(false)}
        >
          {enabled ? (
            <p>다시 저장할 수 있게 되고, 사용자 화면의 점검 안내가 사라져요.</p>
          ) : (
            <>
              <p>끌 때까지 모든 저장이 막히고, 사용자 화면에 아래 문구가 보여요.</p>
              <label className="flex flex-col gap-1.5">
                안내 문구
                <input
                  className={FIELD}
                  value={message}
                  maxLength={100}
                  required
                  onChange={(e) => setMessage(e.target.value)}
                />
              </label>
            </>
          )}
        </ConfirmModal>
      )}
    </>
  )
}
