import { useState } from 'react'
import type { BoardRead, CellRef } from '@timecode/api'
import { shortDate } from '../../schedule/dates'
import { namesOf } from '../../schedule/names'
import { findCell } from '../../timetable/board'
import { lessonRun, substituteChanges } from './cellChange'
import { CheckLine } from './CheckLine'
import { ChangeDialog, InfoRows, MemoInput, TogetherCheck } from './ChangeDialog'
import { Field, IdSelect } from './fields'
import { periodRange } from './text'
import { SubstituteList } from './SubstituteList'
import { useSaveChanges } from './useSaveChanges'

type Props = { board: BoardRead; cell: CellRef; onClose: () => void }

/** 결보강: 보강할 교사를 고르고 결강 사유를 적는다 */
export function SubstituteDialog({ board, cell: ref, onClose }: Props) {
  const run = lessonRun(board, ref)
  const [together, setTogether] = useState(true)
  const sources = together ? run : [ref]
  const cell = findCell(board, ref)!
  const names = namesOf(board)
  const team = cell.teacher_ids.length > 1
  const [absent, setAbsent] = useState<number | null>(team ? null : (cell.teacher_ids[0] ?? null))
  const [teacher, setTeacher] = useState<number | null>(null)
  const [memo, setMemo] = useState('')

  const changes =
    teacher && (absent || !team) ? substituteChanges(sources, absent ?? undefined, teacher) : []
  const save = useSaveChanges(changes, memo, '결보강을 저장했어요', onClose)

  return (
    <ChangeDialog
      title="결보강"
      onClose={onClose}
      onSubmit={save.run}
      disabled={save.disabled}
      pending={save.pending}
      error={save.error}
      status={save.ready && <CheckLine {...save.validation} />}
    >
      <InfoRows
        rows={[
          ['반', names.group(ref.group_id)],
          ['일시', `${shortDate(ref.date)} ${periodRange(sources)}`],
          [
            '결강 수업',
            `${names.subject(cell.subject_id)} · ${cell.teacher_ids.map(names.teacher).join(', ')}`,
          ],
        ]}
      />
      <TogetherCheck
        count={run.length}
        checked={together}
        onChange={(v) => {
          setTogether(v)
          setTeacher(null)
        }}
      />
      {team && (
        <Field label="빠지는 교사">
          <IdSelect
            placeholder="교사 선택"
            value={absent}
            onChange={setAbsent}
            options={cell.teacher_ids.map((id) => ({ value: id, label: names.teacher(id) }))}
          />
        </Field>
      )}
      <SubstituteList
        key={sources.length}
        slots={sources}
        lessons={[cell]}
        board={board}
        value={teacher}
        onChange={setTeacher}
      />
      <MemoInput label="결강 사유" value={memo} onChange={setMemo} />
    </ChangeDialog>
  )
}
