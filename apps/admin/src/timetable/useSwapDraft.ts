import { useMemo, useState } from 'react'
import { indexBoard, refKey, sameRef } from './board'
import { applySwap, checkSwap, checkWeek, mergeChecks, toChanges, toStep } from './swap'
import type { BoardRead, CellRef, SwapStep } from '@timecode/api'
import { useCandidates, useValidation } from './api'

export type Problem = { target: CellRef | null; reason: string }

const sameSteps = (a: SwapStep[], b: SwapStep[]) => JSON.stringify(a) === JSON.stringify(b)

/** 칸 고르기 → 놓기 → 미리보기 상태. 3단 보기와 교체 도우미가 같이 쓴다. */
export function useSwapDraft(board: BoardRead | undefined) {
  const [source, setSource] = useState<CellRef | null>(null)
  const [target, setTarget] = useState<CellRef | null>(null)
  /** 2단계 연쇄 교체를 골랐을 때만. 마지막 단계가 source → target 이다 */
  const [chain, setChain] = useState<SwapStep[] | null>(null)
  const [pairId, setPairId] = useState('')
  const [problem, setProblem] = useState<Problem | null>(null)

  const candidates = useCandidates(source)
  const index = useMemo(() => (board ? indexBoard(board) : null), [board])
  const checks = useMemo(
    () =>
      board && index && source
        ? mergeChecks(checkWeek(board, index, source), candidates.data)
        : null,
    [board, index, source, candidates.data],
  )
  // 저장 뒤 시간표가 새로 오면 이미 안 되는 교체일 수 있어 그때마다 다시 확인한다
  const steps = useMemo(() => {
    if (!board || !source || !target) return null
    if (chain) return candidates.data?.chains.some((c) => sameSteps(c.steps, chain)) ? chain : null
    return checks?.get(refKey(target))?.ok ? [toStep(board, source, target)] : null
  }, [board, source, target, chain, checks, candidates.data])
  const preview = useMemo(
    () => (board && steps ? steps.reduce((b, s) => applySwap(b, s.source, s.target), board) : null),
    [board, steps],
  )
  const changes = useMemo(
    () =>
      steps && !chain && board && source && target
        ? toChanges(board, source, target, pairId)
        : null,
    [steps, chain, board, source, target, pairId],
  )
  const validation = useValidation(changes)

  // 놓은 뒤에 온 서버의 답이 안 된다고 하면(교사 출장 등) 그 이유를 보여 준다
  const answer = target && !chain ? checks?.get(refKey(target)) : undefined
  const refused: Problem | null = answer && !answer.ok ? { target, reason: answer.reason } : null

  const clear = () => {
    setSource(null)
    setTarget(null)
    setChain(null)
    setProblem(null)
  }
  return {
    index,
    /** 놓을 때마다 새로 만드는 값. 저장 화면을 초기화하는 key로도 쓴다. */
    pairId,
    source,
    target: steps ? target : null,
    /** 저장할 교체. 연쇄 교체면 여러 단계 */
    steps,
    candidates,
    checks,
    preview,
    // 연쇄 교체는 서버가 후보를 찾을 때 이미 검사했다
    validation: chain
      ? { data: { ok: true, conflicts: [], warnings: [] }, isError: false, error: null }
      : validation,
    problem: problem ?? refused,
    clear,
    fail: (reason: string) => setProblem({ target: null, reason }),
    pick(ref: CellRef) {
      setSource(ref)
      setTarget(null)
      setChain(null)
      setProblem(null)
    },
    /** 되면 미리보기, 안 되면 이유를 남긴다 */
    place(ref: CellRef, from: CellRef | null = source) {
      if (!board || !index || !from || sameRef(from, ref)) return
      const known = sameRef(from, source) ? checks?.get(refKey(ref)) : undefined
      const check = known ?? checkSwap(board, index, from, ref)
      setSource(from)
      setTarget(check.ok ? ref : null)
      setChain(null)
      setPairId(crypto.randomUUID())
      setProblem(check.ok ? null : { target: ref, reason: check.reason })
    },
    placeChain(picked: SwapStep[]) {
      setTarget(picked.at(-1)!.target)
      setChain(picked)
      setPairId(crypto.randomUUID())
      setProblem(null)
    },
  }
}

export type SwapDraft = ReturnType<typeof useSwapDraft>
