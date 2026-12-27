import { useEffect, useRef } from 'react'
import { Button, cn } from '@timecode/ui'
import { blockKeys, useCellChanges } from '../cell-changes'
import {
  changeSentence,
  periodLabel,
  type Block,
  type GridLesson,
  type Period,
} from '../timetable-grid'
import type { TimetableTarget } from '../timetable-targets'
import { useSheetDrag } from '../use-sheet-drag'
import { shortDateLabel } from '../weekly-date'
import { SheetHandle } from './SheetHandle'

type Props = {
  date: string
  block: Block
  target: TimetableTarget
  targetId: number | null
  periods: Period[]
  onClose: () => void
}

function Lesson({ lesson }: { lesson: GridLesson }) {
  const { change, status, original } = lesson
  const subject = lesson.subject || '과목 미등록'
  const title = status === 'cancelled' ? '휴강' : subject
  const before = original?.subject && original.subject !== title ? original.subject : ''
  const rows = [
    ['반', lesson.group],
    ['선생님', lesson.teacher],
    ['교실', lesson.room],
  ].filter(([, value]) => value)

  return (
    <div>
      <p className="flex flex-wrap gap-x-2 text-xl leading-[1.4] font-bold tracking-[-0.01em] wrap-anywhere">
        <span
          className={cn(
            status === 'cancelled' ? 'text-cancel-fg' : change ? 'text-changed-fg' : undefined,
          )}
        >
          {title}
        </span>
        {before && (
          <s className="text-fg-muted">
            <span className="sr-only">원래 </span>
            {before}
          </s>
        )}
      </p>
      {change && (
        <p className="mt-3 text-base leading-[1.5] break-keep">{changeSentence(lesson)}</p>
      )}
      <dl className="mt-3 grid grid-cols-[3.5rem_1fr] gap-y-1.5 text-sm leading-[1.5]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-fg-muted">{label}</dt>
            <dd className="wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** 시간표 칸을 눌렀을 때. 모바일은 바텀시트, PC는 가운데 창 (Figma WEB/M 칸 상세) */
export function LessonDetail({ date, block, target, targetId, periods, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const { reset, handleProps } = useSheetDrag(dialogRef)
  const isChanged = block.lessons.some(({ change }) => change)
  const { data } = useCellChanges(target, targetId, date, date, isChanged)
  const keys = blockKeys(block, date)
  const changes = data?.filter(({ key }) => keys.includes(key)) ?? []
  const memos = [...new Set(changes.map(({ memo }) => memo))].filter(Boolean).join(', ')
  const updatedAt = changes
    .map((change) => change.updatedAt)
    .sort((a, b) => Date.parse(a) - Date.parse(b))
    .at(-1)

  const start = periods.find(({ number }) => number === block.start)?.start
  const end = periods.find(({ number }) => number === block.end)?.end

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="lesson-detail-title"
      onClose={() => {
        reset()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}
      className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-xl bg-surface p-0 text-fg backdrop:bg-fg/35 motion-safe:transition-transform motion-safe:duration-150 md:inset-0 md:m-auto md:h-fit md:max-w-[420px] md:rounded-xl"
    >
      <div className="flex flex-col px-5 pb-7 md:p-7">
        <SheetHandle {...handleProps} />
        <h2
          id="lesson-detail-title"
          className="mb-1.5 font-mono text-xs leading-[1.3] text-fg-muted"
        >
          {shortDateLabel(date)} · {periodLabel(block)}
          {start && end && ` · ${start}–${end}`}
        </h2>
        <div className="flex flex-col gap-5">
          {block.lessons.map((lesson, index) => (
            <Lesson key={index} lesson={lesson} />
          ))}
        </div>
        {updatedAt && (
          <div className="mt-4 flex flex-col gap-1.5 border-t border-line pt-4 text-xs leading-[1.4] text-fg-secondary">
            {memos && <p className="wrap-anywhere">사유 · {memos}</p>}
            <p>
              등록 ·{' '}
              {shortDateLabel(
                new Date(updatedAt).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }),
              )}
            </p>
          </div>
        )}
        <Button
          variant="secondary"
          className="mt-5 h-12 w-full md:h-10"
          onClick={() => dialogRef.current?.close()}
        >
          닫기
        </Button>
      </div>
    </dialog>
  )
}
