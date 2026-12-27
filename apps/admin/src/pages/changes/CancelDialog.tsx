import { useState } from 'react'
import type { BoardRead, CellRef } from '@timecode/api'
import { shortDate } from '../../schedule/dates'
import { namesOf } from '../../schedule/names'
import { findCell } from '../../timetable/board'
import { cancelChanges, lessonRun } from './cellChange'
import { CheckLine } from './CheckLine'
import { ChangeDialog, MemoInput, More, TogetherCheck } from './ChangeDialog'
import { periodRange } from './text'
import { useSaveChanges } from './useSaveChanges'

type Props = { board: BoardRead; cell: CellRef; onClose: () => void }

/** 휴강: 누른 수업을 비운다. 여러 반에 거는 것은 RangeDialog */
export function CancelDialog({ board, cell: ref, onClose }: Props) {
  const run = lessonRun(board, ref)
  const [together, setTogether] = useState(true)
  const [memo, setMemo] = useState('')
  const sources = together ? run : [ref]
  const names = namesOf(board)
  const cell = findCell(board, ref)
  const save = useSaveChanges(cancelChanges(sources), memo, '휴강을 등록했어요', onClose)
  return (
    <ChangeDialog
      title="이 수업을 휴강할까요?"
      lesson={`${names.group(ref.group_id)} ${shortDate(ref.date)} ${periodRange(sources)} ${names.subject(cell?.subject_id ?? null)}`}
      submitLabel="휴강"
      onClose={onClose}
      onSubmit={save.run}
      disabled={save.disabled}
      pending={save.pending}
      error={save.error}
      status={!save.validation.data?.ok && <CheckLine {...save.validation} />}
    >
      <TogetherCheck count={run.length} checked={together} onChange={setTogether} />
      <More>
        <MemoInput value={memo} onChange={setMemo} />
      </More>
    </ChangeDialog>
  )
}
