import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AFTERSCHOOL_BLOCKS, BLOCK_NUMBERS, blockOf } from '@timecode/api'
import type { BlockChangeCreate, BlockNumber, ChangeCreate, ChangeValidation } from '@timecode/api'
import { Button } from '@timecode/ui'
import { shortDate } from '../../schedule/dates'
import { request } from '../../schedule/http'
import { namesOf } from '../../schedule/names'
import { useBoard, useScheduleMutation } from '../../schedule/queries'
import { showSnackbar } from '../../schedule/snackbarStore'
import { useUndo } from '../../schedule/useUndo'
import { BLOCK_PERIODS } from '../../timetable/week'
import { dayCells, hasLesson, previewDay } from './changeForm'
import { Field, FieldGroup, IdSelect, inputClass, Segmented } from './fields'
import { FreeTeacherList } from './FreeTeacherList'
import { PreviewStrip } from './PreviewStrip'
import { Validation } from './Validation'

const TYPES: { value: BlockChangeCreate['type']; label: string }[] = [
  { value: 'cancel', label: '휴강' },
  { value: 'substitute', label: '보강' },
  { value: 'room', label: '교실변경' },
]
const CLEARED = { teacherId: null, newTeacherId: null, roomId: null }
type Form = {
  type: BlockChangeCreate['type']
  date: string
  courseId: number | null
  block: BlockNumber | null
  memo: string
  teacherId: number | null
  newTeacherId: number | null
  roomId: number | null
}

type Props = { kindField: ReactNode; initialDate: string; initialCourse: number | null }

/** 방과후 강좌의 하루 변경. 두 교시를 한 번에 바꾼다 (TCF-34) */
export function AfterschoolChange({ kindField, initialDate, initialCourse }: Props) {
  const [form, setForm] = useState<Form>({
    type: 'cancel',
    date: initialDate,
    courseId: initialCourse,
    block: null,
    memo: '',
    ...CLEARED,
  })
  const patch = (p: Partial<Form>) => setForm((f) => ({ ...f, ...p }))
  const { type, date } = form

  const query = useBoard(date)
  const board = query.data
  const names = namesOf(board)
  const cells = dayCells([board], date).filter((c) => blockOf(c.period_number))
  const courses = board?.groups.filter((g) => cells.some((c) => c.group_id === g.id)) ?? []
  const course = courses.find((g) => g.id === form.courseId)
  const mine = cells.filter((c) => c.group_id === course?.id)
  const open = BLOCK_NUMBERS.filter((n) => mine.some((c) => blockOf(c.period_number) === n))
  // 하루에 한 번 여는 강좌가 대부분이라 하나뿐이면 고르지 않아도 된다
  const block = open.find((n) => n === form.block) ?? (open.length === 1 ? open[0]! : null)
  const period = block && AFTERSCHOOL_BLOCKS[block][0]
  const cell = mine.find((c) => c.period_number === period)
  const lesson = hasLesson(cell) ? cell : undefined
  const team = (lesson?.teacher_ids.length ?? 0) > 1

  const filled =
    type === 'cancel' ||
    (type === 'room' ? form.roomId : form.newTeacherId && (!team || form.teacherId))
  const body: BlockChangeCreate | null =
    lesson && course && block && filled
      ? {
          date,
          block,
          group_id: course.id,
          type,
          ...(type === 'substitute' && {
            new_teacher_id: form.newTeacherId,
            teacher_id: team ? form.teacherId : null,
          }),
          ...(type === 'room' && { room_id: form.roomId }),
        }
      : null

  const validation = useQuery({
    queryKey: ['admin', 'validate-afterschool', body],
    queryFn: () => request<ChangeValidation>('POST', '/api/afterschool/changes/validate', body),
    enabled: !!body,
    staleTime: 0,
    retry: false,
  })
  const { undo } = useUndo()
  const submit = useScheduleMutation(
    () => request('POST', '/api/afterschool/changes', { ...body, memo: form.memo.trim() || null }),
    () => {
      showSnackbar('방과후 변경을 등록했어요', {
        label: '되돌리기',
        run: () => undo.mutate(undefined),
      })
      patch({ ...CLEARED, courseId: null, block: null, memo: '' })
    },
  )
  const blocked = validation.isFetching || !validation.data?.ok || submit.isPending

  const changes: ChangeCreate[] =
    body && block
      ? AFTERSCHOOL_BLOCKS[block].map((period_number) => ({
          ...body,
          period_number,
          scope: 'group',
        }))
      : []

  return (
    <div className="flex flex-col gap-8 lg:flex-row lg:gap-12">
      <form
        className="flex w-full shrink-0 flex-col gap-6 lg:w-[440px]"
        onSubmit={(e) => {
          e.preventDefault()
          if (body && !blocked) submit.mutate(undefined)
        }}
      >
        {kindField}
        <Field label="날짜">
          <input
            type="date"
            required
            className={inputClass}
            value={date}
            onChange={(e) => patch({ ...CLEARED, date: e.target.value, block: null })}
          />
        </Field>
        <Field label="강좌">
          <IdSelect
            placeholder={
              courses.length || query.isPending ? '강좌 선택' : '이날 여는 강좌가 없어요'
            }
            disabled={!courses.length}
            value={course?.id ?? null}
            onChange={(courseId) => patch({ ...CLEARED, courseId, block: null })}
            options={courses.map((g) => ({ value: g.id, label: g.name }))}
          />
        </Field>
        {open.length > 1 && (
          <Field label="시간">
            <IdSelect
              placeholder="시간 선택"
              value={block}
              onChange={(n) => patch({ ...CLEARED, block: open.find((b) => b === n) ?? null })}
              options={open.map((n) => ({ value: n, label: `방과후${n}` }))}
            />
          </Field>
        )}
        <FieldGroup label="변경">
          <Segmented
            options={TYPES}
            value={type}
            onChange={(value) => patch({ ...CLEARED, type: value })}
          />
        </FieldGroup>

        {cell && !lesson && (
          <p className="text-sm text-fg-muted">
            이미 {cell.status === 'event' ? '행사로 바뀐' : '휴강한'} 시간이에요.
          </p>
        )}
        {type === 'substitute' && lesson && (
          <>
            {team && (
              <Field label="빠지는 교사">
                <IdSelect
                  placeholder="교사 선택"
                  value={form.teacherId}
                  onChange={(teacherId) => patch({ teacherId })}
                  options={lesson.teacher_ids.map((id) => ({
                    value: id,
                    label: names.teacher(id),
                  }))}
                />
              </Field>
            )}
            <FreeTeacherList
              date={date}
              period={lesson.period_number}
              value={form.newTeacherId}
              onChange={(newTeacherId) => patch({ newTeacherId })}
            />
          </>
        )}
        {type === 'room' && lesson && (
          <Field label="바꿀 교실">
            <IdSelect
              placeholder="교실 선택"
              value={form.roomId}
              onChange={(roomId) => patch({ roomId })}
              options={
                board?.rooms
                  .filter((r) => r.id !== lesson.room_id)
                  .map((r) => {
                    const user = cells.find(
                      (c) =>
                        c.room_id === r.id &&
                        c.period_number === period &&
                        c !== cell &&
                        hasLesson(c),
                    )
                    return {
                      value: r.id,
                      label: user ? `${r.name} · ${names.group(user.group_id)} 사용 중` : r.name,
                      disabled: !!user,
                    }
                  }) ?? []
              }
            />
          </Field>
        )}
        <Field label="사유 (로그인한 교직원에게만 보여요)">
          <input
            className={inputClass}
            value={form.memo}
            placeholder="예: 교사 출장"
            onChange={(e) => patch({ memo: e.target.value })}
          />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" disabled={!body || blocked}>
            등록
          </Button>
        </div>
      </form>

      <div className="flex min-w-0 flex-1 flex-col gap-6">
        {query.isError ? (
          <p className="text-sm text-fg-muted">
            시간표를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.
          </p>
        ) : course ? (
          <PreviewStrip
            title={`미리보기 · ${course.name} ${shortDate(date)}`}
            cells={previewDay(mine, changes, date)}
            names={names}
            periods={BLOCK_PERIODS}
          />
        ) : (
          <p className="text-sm text-fg-muted">강좌를 고르면 그날 시간이 보여요.</p>
        )}
        <Validation
          ready={!!body}
          isPending={validation.isPending || validation.isFetching}
          error={validation.error}
          data={validation.data}
        />
      </div>
    </div>
  )
}
