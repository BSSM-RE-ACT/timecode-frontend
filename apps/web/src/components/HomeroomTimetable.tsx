import { useState } from 'react'
import type { Homeroom } from '../lesson-days'
import {
  findLunch,
  holidayNames,
  visibleDays,
  type Block,
  type Now,
  type Period,
} from '../timetable-grid'
import { useWeekTimetable } from '../use-timetable'
import { LessonDetail } from './LessonDetail'
import { MyDay } from './MyDay'
import { StateMessage } from './StateMessage'
import { WeeklyGrid } from './WeeklyGrid'
import { TimetableStatus } from './WeeklyQueryStatus'

type Props = {
  homeroom: Homeroom
  week: string
  /** 모바일에서 고른 날 */
  date: string
  dayPeriods: Period[]
  weekPeriods: Period[]
  now: Now
}

/** 담임 반 시간표. 내 수업과 한 화면에서 함께 본다 */
export function HomeroomTimetable({ homeroom, week, date, dayPeriods, weekPeriods, now }: Props) {
  const { data, error, isError, refetch } = useWeekTimetable('groups', homeroom.id, week)
  const [selected, setSelected] = useState<{ date: string; block: Block } | null>(null)
  const days = data && !isError ? visibleDays(data.gridDays) : null
  // 내 수업에만 주말 수업이 있으면 그날은 우리 반 칸이 없다
  const day = days?.find((item) => item.date === date) ?? { date, lessons: [] }

  return (
    <section aria-labelledby="homeroom-title" className="min-w-0">
      <h2 id="homeroom-title" className="text-lg leading-[1.4] font-bold">
        {homeroom.name}
        <span className="ml-2 text-sm font-normal text-fg-secondary">담임 반</span>
      </h2>
      {!days ? (
        <TimetableStatus shape="list" error={error} onRetry={() => void refetch()} />
      ) : (
        <>
          <div className="md:hidden">
            <MyDay
              target="groups"
              day={day}
              periods={dayPeriods}
              now={now}
              onSelect={(block) => setSelected({ date, block })}
            />
          </div>
          <div className="hidden md:block">
            {days.every(({ lessons }) => lessons.length === 0) ? (
              <StateMessage
                mark
                className="mt-4"
                title="이 주에는 수업이 없어요"
                description={holidayNames(days)}
              />
            ) : (
              <WeeklyGrid
                caption={`${homeroom.name} 주간 시간표`}
                target="groups"
                days={days}
                periods={weekPeriods}
                lunch={findLunch(weekPeriods)}
                now={now}
                onSelect={(date, block) => setSelected({ date, block })}
              />
            )}
          </div>
        </>
      )}
      {selected && (
        <LessonDetail
          {...selected}
          target="groups"
          targetId={homeroom.id}
          periods={selected.date === date ? dayPeriods : weekPeriods}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  )
}
