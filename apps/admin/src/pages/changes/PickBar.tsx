import { useState } from 'react'
import { Button, cn } from '@timecode/ui'
import type { CellRef } from '@timecode/api'
import { dayName, shortDate } from '../../schedule/dates'
import { findCell, refKey } from '../../timetable/board'
import { classesOf, slotLabel } from '../../timetable/week'
import { MemoInput, More, TogetherCheck } from './ChangeDialog'
import { hasLesson } from './changeForm'
import { CheckLine } from './CheckLine'
import { LOOK } from './look'
import { targetsOf } from './cellChange'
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
  /** 고른 칸이 휴강인지. 수업이 옮겨 가서 빈 칸과 구별한다 */
  cancelled: boolean
  actions: Action[]
  /** 다른 곳에서 바뀌어 선택이 풀렸다는 안내 */
  notice: string | null
  /** 추천 칸을 눌렀을 때 */
  onTarget: (target: CellRef) => void
  onChange: (values: Partial<Pick>) => void
  onClose: () => void
}

/** 표의 칸 색이 무엇을 뜻하는지, 그런 칸이 몇 개인지 */
export function Legend({ counts, preview }: { counts: Record<Kind, number>; preview: boolean }) {
  const item = 'flex items-center gap-1.5'
  if (preview)
    return (
      <ul className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-fg-secondary">
        <li className={item}>
          <i className={cn('size-4 rounded-sm', LOOK.source)} />
          고른 수업
        </li>
        <li className={item}>
          <i className={cn('size-4 rounded-sm', LOOK.moved)} />
          자리가 바뀐 수업
        </li>
      </ul>
    )
  return (
    <ul className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-fg-secondary">
      <li className={item}>
        <i className={cn('size-4 rounded-sm', LOOK.open)} />
        바로 바꿀 수 있어요 {counts.swap + counts.move}칸
      </li>
      <li className={item}>
        <i className={cn('size-4 rounded-sm', LOOK.wide)} />
        다른 수업도 함께 움직여요 {counts.chain + counts.together}칸
      </li>
      <li className={item}>
        <i className={cn('size-4 rounded-sm', LOOK.dim)} />
        바꿀 수 없어요
      </li>
    </ul>
  )
}

/** 표 위에 붙어 있는 줄. 바꿀 칸을 고르기 전에는 칸 수와 단추, 고른 뒤에는 확인과 저장 */
export function PickBar({
  pick,
  swap,
  cancelled,
  actions,
  notice,
  onTarget,
  onChange,
  onClose,
}: Props) {
  const [expanded, setExpanded] = useState(false)
  const { board, index, sources, targets, vias, result, option, counts } = swap
  if (!board || !index) return null
  const text = (at: CellRef) => {
    const c = findCell(board, at)
    if (c?.status === 'event') return c.memo ?? '행사'
    return hasLesson(c) ? index.lessonText(c) : '빈 시간'
  }
  const slot = (cells: CellRef[]) => `${shortDate(cells[0]!.date)} ${periodRange(cells)}`
  const lessons = (cells: CellRef[]) => [...new Set(cells.map(text))].join(' / ')
  /** 빈 시간으로는 옮기기만 한다 */
  const arrow = (to: CellRef[]) => (to.some((t) => hasLesson(findCell(board, t))) ? '↔' : '→')
  const subjects = (cells: CellRef[]) => {
    const names = cells.map((at) => {
      const c = findCell(board, at)
      return hasLesson(c) ? board.subjects.find((s) => s.id === c.subject_id)?.name : '빈 시간'
    })
    return [...new Set(names)].join('·')
  }
  const code = index.groupCode
  const box =
    'sticky top-(--topbar) z-30 flex min-h-28 flex-col justify-center gap-3 rounded-md bg-brand-50 px-4 py-3'
  const cancel = (
    <Button type="button" size="sm" variant="secondary" onClick={onClose}>
      취소
    </Button>
  )

  if (!pick.target) {
    const { best } = swap
    const cell = findCell(board, pick.cell)
    const lesson = hasLesson(cell)
    const room = lesson && index.roomName(cell.room_id)
    const shown = actions.filter((a) => expanded || !a.more)
    const total = Object.values(counts).reduce((a, b) => a + b, 0)
    return (
      <div className={box}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div aria-live="polite" className="text-sm">
            <p className="font-medium">
              {code(pick.cell.group_id)}반 {slot(sources.length ? sources : [pick.cell])}{' '}
              {cancelled ? '휴강' : text(pick.cell)}
              {room && ` · ${room}`}
            </p>
            {swap.movable ? (
              <p className="mt-0.5 text-[13px] text-fg-secondary">
                {swap.loading
                  ? '바꿀 수 있는 칸을 찾고 있어요…'
                  : total === 0
                    ? '바꿀 수 있는 칸이 없어요.'
                    : `바꿀 수 있는 칸이 ${total}개 있어요.`}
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
        {(swap.error || notice) && (
          <p role="alert" className="text-[13px] text-cancel-fg">
            {swap.error ? `저장하지 못했어요. ${swap.error}` : notice}
          </p>
        )}
        {!swap.loading && best.length > 0 && (
          <div role="group" aria-label="추천" className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-medium text-brand-600">추천</span>
            {best.map((o) => {
              const cells = targetsOf(sources, o.start)
              return (
                <button
                  key={refKey(o.start)}
                  type="button"
                  className="h-9 rounded-md border border-brand-500 bg-canvas px-3 text-[13px] font-medium text-brand-600 hover:bg-brand-50"
                  onClick={() => onTarget(o.start)}
                >
                  {dayName(o.start.date)} {Number(o.start.date.slice(8))}일 {periodRange(cells)}{' '}
                  {subjects(cells)}
                </button>
              )
            })}
            <span className="text-xs text-fg-secondary">바뀌는 수업이 적고 가까운 순</span>
          </div>
        )}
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
              {slot(sources)} {lessons(sources)} {arrow(targets)} {slot(targets)} {lessons(targets)}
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
                    {text(p.source)} {arrow([p.target])}{' '}
                    {slotLabel(p.target.date, p.target.period_number)} {text(p.target)}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {swap.lunch && (
            <p className="mt-1 text-[13px] text-changed-fg">이어진 수업이 점심에 걸쳐요.</p>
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
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => onChange({ target: null })}
          >
            다시 고르기
          </Button>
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
      {(option || pick.extra.length > 0) && (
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
      )}
    </div>
  )
}
