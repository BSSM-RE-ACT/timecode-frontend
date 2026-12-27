import { useState } from 'react'
import { Button, cn } from '@timecode/ui'
import type { CellRef } from '@timecode/api'
import { shortDate } from '../../schedule/dates'
import { findCell, refKey } from '../../timetable/board'
import { classesOf, slotLabel } from '../../timetable/week'
import { MemoInput, More, TogetherCheck } from './ChangeDialog'
import { hasLesson } from './changeForm'
import { CheckLine } from './CheckLine'
import type { Kind } from './options'
import type { MenuItem } from './PopupMenu'
import { periodRange } from './text'
import type { Pick, SwapPick } from './useSwapPick'

export type Action = MenuItem & {
  /** 더보기를 눌러야 보이는 단추 */
  more?: boolean
}

type Props = {
  pick: Pick
  swap: SwapPick
  actions: Action[]
  onChange: (values: Partial<Pick>) => void
  onClose: () => void
}

const KINDS: { kind: Kind; label: string }[] = [
  { kind: 'swap', label: '맞바꾸기' },
  { kind: 'move', label: '빈 시간으로' },
  { kind: 'chain', label: '세 수업 돌리기' },
  { kind: 'together', label: '다른 반도 함께' },
]

/** 표 위에 붙어 있는 줄. 바꿀 칸을 고르기 전에는 칸 수와 단추, 고른 뒤에는 확인과 저장 */
export function PickBar({ pick, swap, actions, onChange, onClose }: Props) {
  const [expanded, setExpanded] = useState(false)
  const { board, index, sources, targets, vias, result, option, counts } = swap
  if (!board || !index) return null
  const text = (at: CellRef) => {
    const c = findCell(board, at)
    return hasLesson(c) ? index.lessonText(c) : '빈 시간'
  }
  const slot = (cells: CellRef[]) => `${shortDate(cells[0]!.date)} ${periodRange(cells)}`
  const lessons = (cells: CellRef[]) => [...new Set(cells.map(text))].join(' / ')
  const code = index.groupCode
  const box =
    'sticky top-0 z-30 flex min-h-20 flex-col justify-center gap-3 rounded-md bg-brand-50 px-4 py-3 max-md:top-12'
  const cancel = (
    <Button type="button" size="sm" variant="secondary" onClick={onClose}>
      취소
    </Button>
  )

  if (!pick.target) {
    const lesson = hasLesson(findCell(board, pick.cell))
    const shown = actions.filter((a) => expanded || !a.more)
    const total = KINDS.reduce((n, k) => n + counts[k.kind], 0)
    return (
      <div className={box}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div aria-live="polite" className="text-sm">
            <p className="font-medium">
              {code(pick.cell.group_id)}반 {slot(sources.length ? sources : [pick.cell])}{' '}
              {text(pick.cell)}
            </p>
            {swap.movable ? (
              <p className="mt-0.5 text-[13px] text-fg-secondary">
                {swap.loading ? (
                  '바꿀 수 있는 칸을 찾고 있어요…'
                ) : total === 0 ? (
                  '바꿀 수 있는 칸이 없어요.'
                ) : (
                  <>
                    <b className="font-medium text-brand-600">바꿀 수 있는 칸 {total}개</b>
                    {' · '}
                    {KINDS.filter((k) => counts[k.kind])
                      .map((k) => `${k.label} ${counts[k.kind]}`)
                      .join(' · ')}
                  </>
                )}
              </p>
            ) : (
              lesson && <p className="mt-0.5 text-[13px] text-fg-secondary">{swap.blocked}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            {swap.movable && (
              <TogetherCheck
                count={swap.runLength}
                checked={pick.together}
                onChange={(together) => onChange({ together })}
              />
            )}
            {shown.map((a) => (
              <Button
                key={a.label}
                type="button"
                size="sm"
                variant="secondary"
                disabled={!!a.disabled}
                title={a.disabled ?? undefined}
                onClick={a.run}
              >
                {a.label}
              </Button>
            ))}
            {shown.length < actions.length && (
              <button
                type="button"
                className="px-2 text-[13px] text-fg-muted hover:text-fg"
                onClick={() => setExpanded(true)}
              >
                더보기
              </button>
            )}
            {cancel}
          </div>
        </div>
      </div>
    )
  }

  const mates = [...new Set(swap.others.map((p) => p.source.group_id))]
  const grade = board.groups.find((g) => g.id === pick.cell.group_id)?.grade
  const others = classesOf(board).filter((g) => g.grade === grade && g.id !== pick.cell.group_id)
  const { validation } = swap
  const clean = validation.data?.ok && !validation.data.warnings.length && !validation.isFetching
  return (
    <div className={box}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div aria-live="polite" className="min-w-0 flex-1 basis-60 text-sm">
          {!option ? (
            <p className="text-cancel-fg">
              {result && !result.ok ? `${result.reason}. 다른 칸을 눌러 주세요.` : '확인하는 중…'}
            </p>
          ) : vias.length ? (
            <ol className="font-medium">
              <li>
                {slot(sources)} {lessons(sources)} → {slot(targets)}
              </li>
              <li>
                {slot(targets)} {lessons(targets)} → {slot(vias)}
              </li>
              {vias.some((v) => hasLesson(findCell(board, v))) && (
                <li>
                  {slot(vias)} {lessons(vias)} → {slot(sources)}
                </li>
              )}
            </ol>
          ) : (
            <p className="font-medium">
              {slot(sources)} {lessons(sources)} ↔ {slot(targets)} {lessons(targets)}
            </p>
          )}
          {mates.length > 0 && (
            <details className="mt-1 text-[13px] text-fg-secondary">
              <summary className="w-fit cursor-pointer">
                {mates.map(code).join(', ')}반도 같은 시간끼리 함께 바뀌어요
              </summary>
              <ul className="mt-1">
                {swap.others.map((p) => (
                  <li key={refKey(p.source)}>
                    {code(p.source.group_id)} · {slotLabel(p.source.date, p.source.period_number)}{' '}
                    {text(p.source)} ↔ {slotLabel(p.target.date, p.target.period_number)}{' '}
                    {text(p.target)}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {swap.broken > 0 && (
            <p className="mt-1 text-[13px] text-changed-fg">
              {swap.broken}시간 이어진 수업의 일부와 바꿔서 그 수업이 나뉘어요.
            </p>
          )}
          {swap.error ? (
            <p role="alert" className="mt-1 text-cancel-fg">
              {swap.error}
            </p>
          ) : (
            option && !clean && <CheckLine {...validation} />
          )}
        </div>
        <div className="flex items-center gap-2">
          {cancel}
          <Button
            type="button"
            size="sm"
            disabled={!swap.canSave || swap.saving}
            onClick={swap.save}
          >
            {swap.saving ? '저장 중…' : '저장'}
          </Button>
        </div>
      </div>
      <More>
        {others.length > 0 && (
          <div
            role="group"
            aria-label="함께 바꿀 반"
            className="flex flex-wrap items-center gap-1.5"
          >
            <span className="mr-1 text-[13px] text-fg-muted">함께 바꿀 반</span>
            {others.map((g) => {
              const picked = pick.extra.includes(g.id)
              const needed = !picked && mates.includes(g.id)
              return (
                <button
                  key={g.id}
                  type="button"
                  aria-pressed={picked || needed}
                  disabled={needed}
                  title={needed ? '교사나 교실이 겹쳐서 꼭 함께 바꿔야 해요' : undefined}
                  className={cn(
                    'h-8 rounded-md border px-2.5 text-[13px] font-medium',
                    picked || needed
                      ? 'border-fg bg-fg text-white'
                      : 'border-line-strong text-fg-secondary hover:bg-subtle',
                  )}
                  onClick={() =>
                    onChange({
                      extra: picked
                        ? pick.extra.filter((id) => id !== g.id)
                        : [...pick.extra, g.id],
                    })
                  }
                >
                  {g.code}
                </button>
              )
            })}
          </div>
        )}
        <MemoInput value={pick.memo} onChange={(memo) => onChange({ memo })} />
      </More>
    </div>
  )
}
