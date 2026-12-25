import { useQuery } from '@tanstack/react-query'
import { WeeklyQueryStatus } from './WeeklyQueryStatus'
import { Button } from '@timecode/ui'
import { formatClass, type StudentClass } from '../student-preferences'
import { fetchClassGroups, retryWeeklyRequest } from '../timetable-targets'
import { useWeek } from '../use-week'
import { WeekNavigation } from './WeekNavigation'
import { WeeklyTimetable } from './WeeklyTimetable'

type Props = {
  selectedClass: StudentClass
  onOpenSettings: () => void
}

export function WeeklyClassPage({ selectedClass, onOpenSettings }: Props) {
  const { week, currentWeek, setWeek } = useWeek()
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

  return (
    <section className="mt-4 md:mt-0">
      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-4">
        <h1 className="text-xl font-bold tracking-[-0.01em] md:text-2xl">
          {formatClass(selectedClass)}
        </h1>
        <WeekNavigation week={week} currentWeek={currentWeek} onChange={setWeek} />
      </div>

      {group ? (
        <WeeklyTimetable
          label={formatClass(selectedClass)}
          target="groups"
          targetId={group.id}
          week={week}
        />
      ) : (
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
      )}
    </section>
  )
}
