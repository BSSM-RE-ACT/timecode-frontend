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
import { WeeklyTimetable } from './WeeklyTimetable'

type Props = {
  selectedClass: StudentClass
  onOpenSettings: () => void
  unread: UnreadChanges
}

export function WeeklyClassPage({ selectedClass, onOpenSettings, unread }: Props) {
  const { week } = useWeek()
  const { group, isPending, isError, error, refetch } = useClassGroup(selectedClass)
  const afterschool = useAfterschool(week)

  return (
    <WeeklyTimetable
      title={
        <h1 className="text-xl leading-[1.4] font-bold tracking-[-0.01em] md:text-2xl md:leading-[1.35]">
          <span className="sr-only md:not-sr-only">{formatClass(selectedClass)}</span>
          {/* 모바일은 위쪽 메뉴에 반 이름이 있어 몇째 주인지 보여 준다 */}
          <span className="md:hidden"> {monthWeekLabel(week)}</span>
        </h1>
      }
      label={formatClass(selectedClass)}
      target="groups"
      targetId={group?.id ?? null}
      unread={unread}
      courseIds={afterschool.courseIds}
      footer={<AfterschoolPicker {...afterschool} grade={selectedClass.grade} />}
    >
      {isPending || isError ? (
        <TimetableStatus error={error} onRetry={() => void refetch()} />
      ) : (
        <StateMessage className="mt-4" title="선택한 반이 학급 목록에 없어요">
          <Button variant="secondary" className="min-h-11 md:min-h-10" onClick={onOpenSettings}>
            반 바꾸기
          </Button>
        </StateMessage>
      )}
    </WeeklyTimetable>
  )
}
