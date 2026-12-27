import { useState } from 'react'
import type { BoardRead, CellRef } from '@timecode/api'
import { shortDate } from '../../schedule/dates'
import { namesOf } from '../../schedule/names'
import { findCell, findDay, sameRef } from '../../timetable/board'
import { editChanges, lessonRun } from './cellChange'
import { CheckLine } from './CheckLine'
import { ChangeDialog, InfoRows, MemoInput, TogetherCheck } from './ChangeDialog'
import { hasLesson } from './changeForm'
import { Field, IdSelect } from './fields'
import { periodRange } from './text'
import { useSaveChanges } from './useSaveChanges'

type Props = { board: BoardRead; cell: CellRef; onClose: () => void }

/** 수업변경(과목·교사·교실 바꾸기)과 수업추가(빈 시간에 넣기) */
export function EditDialog({ board, cell: ref, onClose }: Props) {
  const found = findCell(board, ref)
  const cell = hasLesson(found) ? found : undefined
  const names = namesOf(board)
  const run = lessonRun(board, ref)
  const [together, setTogether] = useState(true)
  const sources = together ? run : [ref]
  const [subjectId, setSubject] = useState(cell?.subject_id ?? null)
  const [teacherId, setTeacher] = useState(cell?.teacher_ids[0] ?? null)
  const [roomId, setRoom] = useState(cell?.room_id ?? null)
  const [memo, setMemo] = useState('')
  const team = (cell?.teacher_ids.length ?? 0) > 1

  // 같은 시간 다른 반 수업에 쓰이는 교사·교실
  const others = sources.flatMap(
    (s) =>
      findDay(board, s.date)?.cells.filter(
        (c) =>
          hasLesson(c) &&
          c.period_number === s.period_number &&
          !sameRef({ ...c, date: s.date }, s),
      ) ?? [],
  )
  const options = <T extends { id: number; name: string }>(
    list: T[],
    keep: number | null | undefined,
    uses: (c: (typeof others)[number], id: number) => boolean,
  ) =>
    list.map((x) => {
      const user = x.id === keep ? undefined : others.find((c) => uses(c, x.id))
      return {
        value: x.id,
        label: user ? `${x.name} · ${names.group(user.group_id)} 수업 중` : x.name,
        disabled: !!user,
      }
    })

  const adding = !cell
  const save = useSaveChanges(
    editChanges(sources, cell, { subjectId, teacherId, roomId }),
    memo,
    adding ? '수업을 추가했어요' : '수업을 변경했어요',
    onClose,
  )
  const courses = new Set(board.groups.filter((g) => g.type === 'afterschool').map((g) => g.name))

  return (
    <ChangeDialog
      title={adding ? '수업추가' : '수업변경'}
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
          ...(cell
            ? ([
                [
                  '지금 수업',
                  `${names.subject(cell.subject_id)} · ${cell.teacher_ids.map(names.teacher).join(', ')}`,
                ],
              ] as [string, string][])
            : []),
        ]}
      />
      <TogetherCheck count={run.length} checked={together} onChange={setTogether} />
      <Field label="과목">
        <IdSelect
          placeholder="과목 선택"
          value={subjectId}
          onChange={setSubject}
          options={board.subjects
            .filter((s) => s.id === cell?.subject_id || !courses.has(s.name))
            .map((s) => ({ value: s.id, label: s.name }))}
        />
      </Field>
      {team ? (
        <p className="text-sm text-fg-muted">
          교사가 여러 명인 수업이에요. 교사를 바꾸려면 결보강을 써 주세요.
        </p>
      ) : (
        <Field label="교사">
          <IdSelect
            placeholder="교사 선택"
            value={teacherId}
            onChange={setTeacher}
            options={options(board.teachers, cell?.teacher_ids[0], (c, id) =>
              c.teacher_ids.includes(id),
            )}
          />
        </Field>
      )}
      <Field label="교실">
        <IdSelect
          placeholder={cell?.room_id ? '그대로' : '학급 교실'}
          value={roomId}
          onChange={setRoom}
          options={options(board.rooms, cell?.room_id, (c, id) => c.room_id === id)}
        />
      </Field>
      <MemoInput value={memo} onChange={setMemo} />
    </ChangeDialog>
  )
}
