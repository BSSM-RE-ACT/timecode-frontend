import { useEffect, useRef, type ReactNode } from 'react'
import { Button } from '@timecode/ui'

type Props = {
  title: string
  children: ReactNode
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}

/** 되돌릴 수 없는 결정을 한 번 더 묻는 모달 */
export function ConfirmDialog({ title, children, confirmLabel, onConfirm, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onClose={onCancel}
      className="m-auto w-[min(400px,calc(100vw-2rem))] rounded-md bg-surface p-6 text-fg backdrop:bg-fg/30"
    >
      <h2 className="text-[17px] leading-[1.4] font-bold">{title}</h2>
      <p className="mt-2 text-sm leading-[1.5] text-fg-secondary">{children}</p>
      <div className="mt-6 flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          취소
        </Button>
        <Button type="button" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  )
}
