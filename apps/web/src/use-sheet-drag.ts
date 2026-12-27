import { useRef, type PointerEvent, type RefObject } from 'react'

/** 모바일 바텀시트: 위쪽 손잡이를 아래로 끌면 닫힌다 */
export function useSheetDrag(dialogRef: RefObject<HTMLDialogElement | null>) {
  const drag = useRef<{ pointerId: number; startY: number } | null>(null)

  function reset() {
    drag.current = null
    const dialog = dialogRef.current
    if (dialog) {
      dialog.style.transitionDuration = ''
      dialog.style.transform = ''
    }
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    const dialog = dialogRef.current
    if (!dialog || !event.isPrimary || event.button !== 0) return

    drag.current = { pointerId: event.pointerId, startY: event.clientY }
    event.currentTarget.setPointerCapture(event.pointerId)
    dialog.style.transitionDuration = '0ms'
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const dialog = dialogRef.current
    if (!dialog || drag.current?.pointerId !== event.pointerId) return

    const distance = Math.max(0, event.clientY - drag.current.startY)
    dialog.style.transform = `translateY(${distance}px)`
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (current?.pointerId !== event.pointerId) return

    const shouldClose = event.type === 'pointerup' && event.clientY - current.startY >= 64
    reset()
    if (shouldClose) dialogRef.current?.close()
  }

  const handleProps = {
    onPointerDown: start,
    onPointerMove: move,
    onPointerUp: finish,
    onPointerCancel: finish,
    onLostPointerCapture: finish,
  }
  return { reset, handleProps }
}
