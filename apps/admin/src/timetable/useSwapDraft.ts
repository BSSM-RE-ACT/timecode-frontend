import { useMemo, useState } from 'react'
import { indexBoard, sameRef } from './board'
import { applySwap, checkSwap, checkWeek, toChanges } from './swap'
import type { BoardRead, CellRef } from '@timecode/api'
import { useValidation } from './api'

export type Problem = { target: CellRef | null; reason: string }

/** 칸 고르기 → 놓기 → 미리보기 상태. 3단 보기와 교체 도우미가 같이 쓴다. */
export function useSwapDraft(board: BoardRead | undefined) {
  const [source, setSource] = useState<CellRef | null>(null)
  const [target, setTarget] = useState<CellRef | null>(null)
  const [pairId, setPairId] = useState('')
  const [problem, setProblem] = useState<Problem | null>(null)

  const index = useMemo(() => (board ? indexBoard(board) : null), [board])
  const checks = useMemo(
    () => (board && index && source ? checkWeek(board, index, source) : null),
    [board, index, source],
  )
  // 저장 뒤 시간표가 새로 오면 이미 안 되는 교체일 수 있어 그때마다 다시 확인한다
  const ready = !!(board && index && source && target && checkSwap(board, index, source, target).ok)
  const preview = useMemo(
    () => (ready && board && source && target ? applySwap(board, source, target) : null),
    [ready, board, source, target],
  )
  const changes = useMemo(
    () => (ready && board && source && target ? toChanges(board, source, target, pairId) : null),
    [ready, board, source, target, pairId],
  )
  const validation = useValidation(changes)

  const clear = () => {
    setSource(null)
    setTarget(null)
    setProblem(null)
  }
  return {
    index,
    /** 놓을 때마다 새로 만드는 값. 저장 화면을 초기화하는 key로도 쓴다. */
    pairId,
    source,
    target: ready ? target : null,
    checks,
    preview,
    validation,
    problem,
    clear,
    fail: (reason: string) => setProblem({ target: null, reason }),
    pick(ref: CellRef) {
      setSource(ref)
      setTarget(null)
      setProblem(null)
    },
    /** 되면 미리보기, 안 되면 이유를 남긴다 */
    place(ref: CellRef, from: CellRef | null = source) {
      if (!board || !index || !from || sameRef(from, ref)) return
      const check = checkSwap(board, index, from, ref)
      setSource(from)
      setTarget(check.ok ? ref : null)
      setPairId(crypto.randomUUID())
      setProblem(check.ok ? null : { target: ref, reason: check.reason })
    },
  }
}

export type SwapDraft = ReturnType<typeof useSwapDraft>
