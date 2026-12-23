import { Button } from '@timecode/ui'
import { useUndo, useUndoShortcut } from './useUndo'

/** 화면 제목 오른쪽에 두는 실행 취소·다시 실행. 단축키도 같이 켜진다. */
export function UndoButtons() {
  const history = useUndo()
  useUndoShortcut(history)
  const pending = history.undo.isPending || history.redo.isPending
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        title="Ctrl+Z"
        disabled={pending}
        onClick={() => history.undo.mutate(undefined)}
      >
        실행 취소
      </Button>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        title="Ctrl+Shift+Z"
        disabled={pending}
        onClick={() => history.redo.mutate(undefined)}
      >
        다시 실행
      </Button>
    </>
  )
}
