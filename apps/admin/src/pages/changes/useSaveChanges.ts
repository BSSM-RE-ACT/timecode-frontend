import { useState } from 'react'
import type { ChangeCreate } from '@timecode/api'
import { request } from '../../schedule/http'
import { useScheduleMutation } from '../../schedule/queries'
import { showSnackbar } from '../../schedule/snackbarStore'
import { useUndo } from '../../schedule/useUndo'
import { errorText, useValidation } from '../../timetable/api'

/** 변경을 미리 검증하고, 저장하면 되돌리기를 준다 */
export function useSaveChanges(
  changes: ChangeCreate[],
  /** 충돌과 상관없어서 저장할 때만 붙인다. 글자를 칠 때마다 다시 검증하지 않게 */
  memo: string,
  message: string,
  onSaved: () => void,
) {
  const ready = changes.length > 0
  const validation = useValidation(ready ? changes : null)
  const { undo } = useUndo()
  const [error, setError] = useState<string | null>(null)
  const save = useScheduleMutation(
    async () => {
      setError(null)
      try {
        await request('POST', '/api/changes/batch', {
          changes: changes.map((c) => ({ ...c, memo: memo.trim() || null })),
        })
      } catch (e) {
        setError(errorText(e))
        throw e
      }
    },
    () => {
      showSnackbar(message, { label: '되돌리기', run: () => undo.mutate(undefined) })
      onSaved()
    },
  )
  return {
    ready,
    validation,
    error,
    pending: save.isPending,
    disabled: !ready || validation.isFetching || !validation.data?.ok,
    run: () => save.mutate(undefined),
  }
}
