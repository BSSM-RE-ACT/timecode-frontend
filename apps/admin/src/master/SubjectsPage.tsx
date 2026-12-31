import { useQuery } from '@tanstack/react-query'
import type { BaseSlotRead } from '@timecode/api'
import { cn } from '@timecode/ui'
import { ApiError, request } from '../http'
import { josa } from '../josa'
import { revertBatch, roomsError, saveRooms } from '../schedule/baseRooms'
import { today } from '../schedule/dates'
import { useList, type Room } from './api'
import { NoRooms } from './NoRooms'
import { ResourcePage, type FormValues } from './ResourcePage'
import {
  lessonsOf,
  MIXED,
  roomChanges,
  roomField,
  roomValues,
  type SubjectLesson,
} from './subjectRooms'
import { inputClass } from './ui'
import { currentTerm } from './validate'

/** 과목 이름과, 그 과목 수업을 하는 교실 */
export function SubjectsPage() {
  const terms = useList('terms')
  const groups = useList('groups')
  const teachers = useList('teachers')
  const rooms = useList('rooms')
  const term = currentTerm(terms.data ?? [])
  const slots = useQuery({
    queryKey: ['admin', 'base-slots', term?.id],
    queryFn: () => request<BaseSlotRead[]>('GET', `/base-slots?term_id=${term!.id}`),
    enabled: !!term,
  })
  const now = today()
  /** 지난 시간표는 바꾸지 않으므로 오늘부터, 학기 전이면 개학일부터 */
  const from = term && term.start_date > now ? term.start_date : now
  const lessons = (subjectId: number | undefined) =>
    subjectId && term && term.end_date >= now ? lessonsOf(slots.data ?? [], subjectId, from) : []

  const nameIn = (rows: { id: number; name: string }[] | undefined, id: number) =>
    rows?.find((r) => r.id === id)?.name ?? '?'
  const roomText = (list: SubjectLesson[]) => {
    const ids = new Set(list.flatMap((l) => l.slots.map((s) => s.room_id)))
    return [...ids].map((id) => (id ? nameIn(rooms.data, id) : '홈교실')).join(', ') || '—'
  }
  const lessonText = (l: SubjectLesson) => ({
    who: [
      l.groupIds.map((id) => groups.data?.find((g) => g.id === id)?.code ?? '?').join('·'),
      l.teacherIds.map((id) => nameIn(teachers.data, id)).join(', '),
    ]
      .filter(Boolean)
      .join(' '),
    times: l.times,
  })

  return (
    <ResourcePage
      resource="subjects"
      title="과목"
      noun="과목"
      description="과목 이름과 수업하는 교실"
      related={[terms, groups, teachers, rooms, ...(term ? [slots] : [])]}
      searchPlaceholder="과목 검색"
      searchText={(s) => s.name}
      nameOf={(s) => s.name}
      columns={[
        { label: '이름', render: (s) => s.name },
        {
          label: '교실',
          className: 'whitespace-normal text-fg-secondary',
          render: (s) => roomText(lessons(s.id)),
        },
      ]}
      fields={() => [{ name: 'name', label: '이름', required: true }]}
      extra={(s, values, set) =>
        s && (
          <LessonRooms
            lessons={lessons(s.id)}
            text={lessonText}
            rooms={rooms.data ?? []}
            values={values}
            onChange={set}
            from={from}
          />
        )
      }
      toForm={(s) => ({ name: s?.name ?? '', ...roomValues(lessons(s?.id)) })}
      toBody={(v) => ({ name: v.name })}
      beforeSave={async (s, values) => {
        const changed = roomChanges(lessons(s?.id), values)
        if (!changed.length) return
        try {
          const { batch_id } = await saveRooms({ effective_from: from, slots: changed })
          return () => revertBatch(batch_id)
        } catch (e) {
          throw new ApiError(409, roomsError(e))
        }
      }}
      validate={(v, others) =>
        others.some((o) => o.name === v.name)
          ? `같은 이름의 ${josa('과목', '이', '가')} 있어요.`
          : null
      }
    />
  )
}

type Props = {
  lessons: SubjectLesson[]
  text: (lesson: SubjectLesson) => { who: string; times: string }
  rooms: Room[]
  values: FormValues
  onChange: (values: FormValues) => void
  from: string
}

function LessonRooms({ lessons, text, rooms, values, onChange, from }: Props) {
  if (lessons.length === 0)
    return <p className="text-[13px] text-fg-muted">이번 학기 시간표에 이 과목 수업이 없어요.</p>
  if (rooms.length === 0) return <NoRooms />
  const picked = new Set(lessons.map((l) => String(values[roomField(l.key)] ?? l.room)))
  const all = picked.size === 1 ? [...picked][0]! : MIXED
  const select = (label: string, value: string, onPick: (room: string) => void) => (
    <select
      aria-label={label}
      className={cn(inputClass, 'w-40 shrink-0')}
      value={value}
      onChange={(e) => onPick(e.target.value)}
    >
      {value === MIXED && <option value={MIXED}>여러 교실</option>}
      <option value="">홈교실</option>
      {rooms.map((r) => (
        <option key={r.id} value={r.id}>
          {r.name}
        </option>
      ))}
    </select>
  )
  return (
    <fieldset className="flex flex-col gap-2 text-sm">
      <legend className="mb-1.5 text-[13px] text-fg-secondary">교실</legend>
      {lessons.length > 1 && (
        <div className="flex items-center justify-between gap-3 border-b border-line pb-2 font-medium">
          모든 반 한 번에
          {select('모든 반 교실', all, (room) =>
            onChange(Object.fromEntries(lessons.map((l) => [roomField(l.key), room]))),
          )}
        </div>
      )}
      {lessons.map((l) => {
        const { who, times } = text(l)
        return (
          <div key={l.key} className="flex items-center justify-between gap-3">
            <span className="min-w-0">
              {who}
              <span className="block text-xs text-fg-muted">{times}</span>
            </span>
            {select(`${who} 교실`, String(values[roomField(l.key)] ?? l.room), (room) =>
              onChange({ [roomField(l.key)]: room }),
            )}
          </div>
        )
      })}
      <p className="text-xs leading-[1.5] text-fg-muted">
        {Number(from.slice(5, 7))}월 {Number(from.slice(8))}일부터 매주 바뀌고 지난 시간표와 이미
        교체해 둔 날은 그대로예요. 하루만 바꾸려면 시간표 변경에서 바꿔 주세요.
      </p>
    </fieldset>
  )
}
