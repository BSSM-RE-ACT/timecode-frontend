import { useQuery } from '@tanstack/react-query'
import { WeeklyQueryStatus } from './WeeklyQueryStatus'
import { Button } from '@timecode/ui'
import { formatClass, type StudentClass } from '../student-preferences'
import { fetchClassGroups, retryWeeklyRequest } from '../timetable-targets'
import { useWeek } from '../use-week'
import { monthWeekLabel } from '../weekly-date'
import { useAfterschool } from '../use-afterschool'
import { AfterschoolPicker } from './AfterschoolPicker'
import { WeeklyTimetable } from './WeeklyTimetable'

type Props = {
  selectedClass: StudentClass
  onOpenSettings: () => void
}

export function WeeklyClassPage({ selectedClass, onOpenSettings }: Props) {
  const { week } = useWeek()
  const { grade, classNumber } = selectedClass
  const classCode = `${grade}-${classNumber}`
  const {
    data: groups,
    isPending,
    isError,
    error,
    refetch,
  } = useQuery({
    retry: retryWeeklyRequest,
    queryKey: ['timetable-targets', 'groups'],
    queryFn: ({ signal }) => fetchClassGroups(signal),
  })
  const group = groups?.find(
    ({ code, grade: groupGrade }) => code === classCode && groupGrade === grade,
  )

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
      courseIds={afterschool.courseIds}
      footer={<AfterschoolPicker {...afterschool} grade={grade} />}
    >
      <div className="mt-4 max-w-lg rounded-lg border border-line bg-subtle px-4 py-3">
        {isPending || isError ? (
          <WeeklyQueryStatus label="학급 목록" error={error} onRetry={() => void refetch()} />
        ) : (
          <>
            <p className="text-sm text-fg-secondary" role="status">
              선택한 반이 학급 목록에 없어요.
            </p>
            <Button
              type="button"
              variant="secondary"
              className="mt-3 min-h-11 md:min-h-10"
              onClick={onOpenSettings}
            >
              반 바꾸기
            </Button>
          </>
        )}
      </div>
    </WeeklyTimetable>
  )
}
