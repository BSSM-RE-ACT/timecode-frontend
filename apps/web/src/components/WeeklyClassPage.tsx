import { useSearchParams } from 'react-router'
import { Button } from '@timecode/ui'
import { StateMessage } from './StateMessage'
import { TimetableStatus } from './WeeklyQueryStatus'
import { formatClass, type StudentClass } from '../student-preferences'
import { useClassGroup } from '../use-timetable'
import type { UnreadChanges } from '../use-unread-changes'
import { useWeek } from '../use-week'
import { monthWeekLabel } from '../weekly-date'
import { useAfterschool } from '../use-afterschool'
import { AfterschoolPicker } from './AfterschoolPicker'
import { useTargets } from '../use-targets'
import { TargetPicker } from './TargetPicker'
import { WeeklyTimetable } from './WeeklyTimetable'

type Props = {
  selectedClass: StudentClass | null
  onOpenSettings: () => void
  unread: UnreadChanges
}

/** 우리 반 주간 시간표. 주소에 id가 있으면 설정은 그대로 두고 그 반을 보여 준다 */
export function WeeklyClassPage({ selectedClass, onOpenSettings, unread }: Props) {
  const { week } = useWeek()
  const [params, setParams] = useSearchParams()
  const mine = useClassGroup(selectedClass)
  const targets = useTargets('groups')
  const afterschool = useAfterschool(week)

  const picked = targets.data?.find(({ id }) => String(id) === params.get('id'))
  const other = picked && picked.id !== mine.group?.id ? picked : null
  const name = other?.name ?? (selectedClass ? formatClass(selectedClass) : '다른 반 보기')
  // 주소의 반을 확인하는 동안 우리 반을 먼저 보여 주지 않는다
  const isChecking = params.has('id') && targets.isPending

  function show(id: number | null) {
    const next = new URLSearchParams(params)
    if (id === null || id === mine.group?.id) next.delete('id')
    else next.set('id', String(id))
    setParams(next, { preventScrollReset: true })
  }

  return (
    <WeeklyTimetable
      title={
        <div className="flex min-w-0 flex-col md:flex-row md:flex-wrap md:items-baseline md:gap-x-2.5">
          <p className="text-xl leading-[1.4] font-bold tracking-[-0.01em] md:hidden">
            {monthWeekLabel(week)}
          </p>
          <div className="flex flex-wrap items-center gap-x-2">
            <h1 className="text-sm font-medium md:text-2xl md:font-bold md:tracking-[-0.01em]">
              <TargetPicker
                target="groups"
                selectedId={other?.id ?? mine.group?.id ?? null}
                onChoose={show}
                label={other || selectedClass ? `${name}, 다른 반 보기` : undefined}
                className="min-h-8 md:min-h-11"
              >
                {name}
              </TargetPicker>
            </h1>
            {other && selectedClass && (
              <button
                type="button"
                onClick={() => show(null)}
                className="min-h-8 cursor-pointer text-xs text-brand-500 hover:underline"
              >
                우리 반으로
              </button>
            )}
          </div>
        </div>
      }
      label={name}
      target="groups"
      targetId={isChecking ? null : (other?.id ?? mine.group?.id ?? null)}
      unread={other ? undefined : unread}
      courseIds={other ? undefined : afterschool.courseIds}
      footer={
        !other &&
        selectedClass && <AfterschoolPicker {...afterschool} grade={selectedClass.grade} />
      }
    >
      {isChecking || (selectedClass && (mine.isPending || mine.isError)) ? (
        <TimetableStatus error={mine.error} onRetry={() => void mine.refetch()} />
      ) : (
        <StateMessage
          className="mt-4"
          title={selectedClass ? '선택한 반이 학급 목록에 없어요' : '아직 내 반을 고르지 않았어요'}
          description={selectedClass ? undefined : '반을 고르면 이 기기에 저장돼요'}
        >
          <Button variant="secondary" className="min-h-11 md:min-h-10" onClick={onOpenSettings}>
            {selectedClass ? '반 바꾸기' : '반 고르기'}
          </Button>
        </StateMessage>
      )}
    </WeeklyTimetable>
  )
}
