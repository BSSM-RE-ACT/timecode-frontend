import { useEffect } from 'react'
import { request } from './http'
import { useScheduleMutation } from './queries'
import { showSnackbar } from './snackbarStore'

/** 내가 한 최근 작업을 취소·다시 실행 (관리자별) */
export function useUndo() {
  const redo = useScheduleMutation(
    () => request('POST', '/api/admin/redo'),
    () => showSnackbar('다시 실행했어요'),
  )
  const undo = useScheduleMutation(
    () => request('POST', '/api/admin/undo'),
    () =>
      showSnackbar('실행을 취소했어요', { label: '다시 실행', run: () => redo.mutate(undefined) }),
  )
  return { undo, redo }
}

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))

/** Ctrl/⌘+Z, Shift 를 같이 누르면 다시 실행. 입력 중에는 브라우저 기본 동작을 둔다. */
export function useUndoShortcut({ undo, redo }: ReturnType<typeof useUndo>) {
  const pending = undo.isPending || redo.isPending
  const [runUndo, runRedo] = [undo.mutate, redo.mutate]
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || isTyping(e.target)) return
      e.preventDefault()
      if (pending || e.repeat) return
      if (e.shiftKey) runRedo(undefined)
      else runUndo(undefined)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pending, runUndo, runRedo])
}
