import type { ChangeBatchRead } from '@timecode/api'
import { request } from '../schedule/http'
import { useScheduleMutation } from '../schedule/queries'
import { showSnackbar } from '../schedule/snackbarStore'
import { useSwap } from './api'
import type { SwapDraft } from './useSwapDraft'

/** 미리보기 중인 교체를 저장하고, 스낵바로 되돌리기를 준다 */
export function useSaveSwap(
  draft: SwapDraft,
  /** 저장하면 결과, 되돌리면 null */
  onChange?: (result: ChangeBatchRead | null) => void,
) {
  // 교체 한 건을 지우면 짝도 같이 지워진다. 연쇄 교체는 방금 한 저장을 통째로 취소한다
  const undo = useScheduleMutation(
    ({ changes }: ChangeBatchRead) =>
      changes.length > 2
        ? request('POST', '/api/admin/undo')
        : request('DELETE', `/api/changes/${changes[0]!.id}`),
    () => {
      showSnackbar('교체를 되돌렸어요')
      onChange?.(null)
    },
  )
  const swap = useSwap((result) => {
    showSnackbar('교체를 저장했어요', { label: '되돌리기', run: () => undo.mutate(result) })
    draft.clear()
    onChange?.(result)
  })
  return {
    pending: swap.isPending,
    /** 다른 칸으로 다시 놓으면 지난 실패 이유는 감춘다 */
    error: swap.variables?.swaps === draft.steps ? swap.error : null,
    run(memo: string | null) {
      if (draft.steps) swap.mutate({ swaps: draft.steps, memo })
    },
  }
}
