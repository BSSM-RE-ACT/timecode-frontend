import { useState } from 'react'
import { AlertBanner, Button } from '@timecode/ui'
import { ApiError } from '../schedule/http'
import { errorText } from './api'
import { findCell, hasLesson, type BoardIndex } from './board'
import { applySwap } from './swap'
import type { BoardRead, CellRef, SwapStep } from '@timecode/api'
import type { SwapDraft } from './useSwapDraft'
import { slotLabel } from './week'

type Props = {
  board: BoardRead
  draft: SwapDraft
  saving: boolean
  saveError: unknown
  onSave: (memo: string | null) => void
}

/** 단계마다 앞 단계를 적용한 시간표를 기준으로 적는다 */
function describeSteps(board: BoardRead, index: BoardIndex, steps: SwapStep[]) {
  const lines: { line: string; moves: boolean }[] = []
  steps.reduce((now, step) => {
    const text = (ref: CellRef) => {
      const cell = findCell(now, ref)
      return `${slotLabel(ref.date, ref.period_number)} ${hasLesson(cell) ? index.lessonText(cell) : '빈 칸'}`
    }
    const moves = !hasLesson(findCell(now, step.target))
    lines.push({ line: `${text(step.source)} ${moves ? '→' : '↔'} ${text(step.target)}`, moves })
    return applySwap(now, step.source, step.target)
  }, board)
  return lines
}

/** 고른 칸 안내 → 교체 미리보기 요약·검증 → 저장 */
export function SwapPanel({ board, draft, saving, saveError, onSave }: Props) {
  const [memo, setMemo] = useState('')
  const { index, source, target, steps, problem, validation } = draft
  if (!index) return null

  if (problem || !source || !target || !steps) {
    const label = (ref: CellRef) => slotLabel(ref.date, ref.period_number)
    const code = source && index.groupCode(source.group_id)
    // 끄는 도중에 시간표가 밀리지 않도록, 고르기 전에도 같은 높이로 자리를 잡아 둔다
    return (
      <AlertBanner
        tone={problem ? 'changed' : 'info'}
        label={problem ? '경고' : source ? '선택' : '교체'}
        action={
          (problem || source) && (
            <button type="button" className="hover:underline" onClick={draft.clear}>
              {problem ? '닫기' : '선택 취소'}
            </button>
          )
        }
      >
        {problem
          ? `${source && problem.target ? `${code} ${label(source)} ↔ ${label(problem.target)} — ` : ''}${problem.reason}`
          : source
            ? `${code} ${label(source)} ${index.lessonText(findCell(board, source) ?? null)} — 점선 칸에 놓거나 누르면 교체 미리보기가 나와요.`
            : '바꿀 수업을 끌거나 눌러 주세요. 바꿀 수 있는 칸이 점선으로 표시돼요.'}
      </AlertBanner>
    )
  }

  const chained = steps.length > 1
  const lines = describeSteps(board, index, steps)
  const result = validation.data
  const failed = result && !result.ok
  // 409로 저장이 막힌 이유가 검증 결과보다 정확하다
  const error = saveError ?? (validation.isError ? validation.error : null)
  const tone =
    error || failed ? 'error' : !result ? 'info' : result.warnings.length ? 'changed' : 'success'
  const message = error
    ? errorText(error)
    : failed
      ? result.conflicts.map((c) => c.message).join(', ')
      : !result
        ? '겹치는 수업이 있는지 확인하고 있어요…'
        : result.warnings.length
          ? result.warnings.map((w) => w.message).join(', ')
          : '겹치는 교사·교실이 없어요.'

  return (
    <section
      aria-label="교체 미리보기"
      className="flex flex-col gap-3 rounded-md border border-line-strong bg-canvas p-4"
    >
      <div className="text-sm leading-[1.5] text-fg">
        <strong className="mr-2 font-bold">
          {index.groupCode(source.group_id)}{' '}
          {chained ? '2단계 교체' : lines[0]!.moves ? '이동' : '교체'} 미리보기
        </strong>
        {chained ? (
          <ol className="mt-1 list-inside list-decimal">
            {lines.map(({ line }) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        ) : (
          lines[0]!.line
        )}
      </div>
      <AlertBanner
        tone={tone}
        label={tone === 'error' ? '오류' : tone === 'changed' ? '경고' : '검증'}
      >
        {message}
        {saveError instanceof ApiError && saveError.status === 409 && ' 시간표를 새로 불러왔어요.'}
      </AlertBanner>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          onSave(memo.trim() || null)
        }}
      >
        <input
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          aria-label="교체 사유 (선택)"
          placeholder="사유 (선택)"
          className="h-10 min-w-40 flex-1 rounded-md border border-line-strong px-3 text-sm text-fg placeholder:text-fg-muted"
        />
        <Button type="button" variant="secondary" onClick={draft.clear}>
          취소
        </Button>
        <Button type="submit" disabled={saving || !result?.ok}>
          {saving ? '저장 중…' : '교체 저장'}
        </Button>
      </form>
    </section>
  )
}
