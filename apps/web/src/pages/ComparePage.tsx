import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useOutletContext, useSearchParams } from 'react-router'
import { cn } from '@timecode/ui'
import { useMe } from '../auth'
import { compareDays, countSlots } from '../compare'
import {
  CompareDayTable,
  CompareGroupTables,
  CompareTeacherTable,
  type CompareKind,
} from '../components/CompareTables'
import { SwapIcon } from '../components/SwapIcon'
import { StateMessage } from '../components/StateMessage'
import type { StudentLayoutContext } from '../components/StudentLayout'
import { TimetableStatus } from '../components/WeeklyQueryStatus'
import { WeekNavigation } from '../components/WeekNavigation'
import { fetchTargets, retryWeeklyRequest, WeeklyRequestError } from '../timetable-targets'
import { holidayNames } from '../timetable-grid'
import { useNow } from '../use-now'
import {
  useClassGroup,
  useClassGroups,
  usePeriods,
  useWeekTimetable,
  type TargetId,
} from '../use-timetable'
import { useWeek } from '../use-week'
import { weekdayLabel } from '../weekly-date'

type Option = { id: TargetId; name: string; label: string; section: string }

function useOptions(kind: CompareKind) {
  const me = useMe()
  const groups = useClassGroups(kind === 'groups')
  const teachers = useQuery({
    retry: retryWeeklyRequest,
    queryKey: ['timetable-targets', 'teachers'],
    queryFn: ({ signal }) => fetchTargets('teachers', signal),
    enabled: kind === 'teachers',
  })
  const options: Option[] =
    kind === 'groups'
      ? (groups.data ?? []).map(({ id, name, grade }) => ({
          id,
          name,
          label: name,
          section: grade ? `${grade}학년` : '기타',
        }))
      : [
          ...(me.data
            ? [{ id: 'me' as const, name: '나', label: me.data.name, section: '내 수업' }]
            : []),
          ...(teachers.data ?? []).map(({ id, name, subtitle }) => ({
            id,
            name,
            label: [name, subtitle].filter(Boolean).join(' · '),
            section: '선생님',
          })),
        ]
  const { isPending, error, refetch } = kind === 'groups' ? groups : teachers
  return { options, isPending, error, refetch }
}

function TargetSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: TargetId | null
  options: Option[]
  onChange: (id: string) => void
}) {
  const sections = [...new Set(options.map(({ section }) => section))]
  return (
    <label className="relative flex min-w-0 flex-1 flex-col gap-0.5 rounded-lg border border-line-strong bg-surface px-3 py-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-500 md:w-44 md:flex-none">
      <span className="text-xs leading-[1.4] text-fg-muted">{label}</span>
      <span className="truncate pr-4 text-sm leading-[1.5] font-medium" aria-hidden="true">
        {options.find(({ id }) => id === value)?.label ?? '고르기'}
      </span>
      <span
        aria-hidden="true"
        className="absolute right-3 bottom-4 size-1.5 rotate-45 border-r border-b text-fg-secondary"
      />
      <select
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 size-full cursor-pointer text-base opacity-0"
      >
        <option value="" disabled>
          고르기
        </option>
        {sections.map((section) => (
          <optgroup key={section} label={section}>
            {options
              .filter((option) => option.section === section)
              .map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </label>
  )
}

function Legend({ kind }: { kind: CompareKind }) {
  const item = (mark: string, text: string) => (
    <li className="flex items-center gap-1.5">
      <span aria-hidden="true" className={cn('h-2.5 w-3.5 rounded-[3px]', mark)} />
      {text}
    </li>
  )
  return (
    <ul className="flex flex-wrap gap-x-3.5 gap-y-1 text-xs leading-[1.4] text-fg-secondary">
      {kind === 'groups' && item('border-[1.5px] border-brand-500', '같은 시간 같은 수업')}
      {item('bg-brand-50', kind === 'groups' ? '둘 다 빈 시간' : '둘 다 수업 없는 시간')}
    </ul>
  )
}

/** 시간표 비교 (Figma WEB/M·WEB/D 시간표 비교). 조회 전용이다 */
export function ComparePage() {
  const { preferences } = useOutletContext<StudentLayoutContext>()
  const [params, setParams] = useSearchParams()
  const { week, currentWeek, setWeek } = useWeek()
  const { date: today } = useNow()
  const [pickedDay, setPickedDay] = useState<string | null>(null)

  const kind: CompareKind = params.get('type') === 'teachers' ? 'teachers' : 'groups'
  const { options, isPending, error, refetch } = useOptions(kind)
  const myGroup = useClassGroup(preferences.selectedClass).group
  const mine = kind === 'groups' ? myGroup?.id : options.find(({ id }) => id === 'me')?.id

  const readId = (key: string) =>
    options.find(({ id }) => String(id) === params.get(key))?.id ?? null
  const a = params.has('a') ? readId('a') : (mine ?? null)
  const b = readId('b')

  function choose(next: Record<string, string>) {
    const updated = new URLSearchParams(params)
    for (const [key, value] of Object.entries(next)) updated.set(key, value)
    setParams(updated, { replace: true, preventScrollReset: true })
  }

  const isReady = a !== null && b !== null && a !== b
  const first = useWeekTimetable(kind, isReady ? a : null, week)
  const second = useWeekTimetable(kind, isReady ? b : null, week)
  const periods = usePeriods(week === currentWeek ? today : week, isReady)

  const nameOf = (id: TargetId | null) => options.find((option) => option.id === id)?.name ?? ''
  const names = { a: nameOf(a), b: nameOf(b) }
  const myLabel = kind === 'groups' ? '우리 반' : '나'
  const labels = {
    a: a !== null && a === mine ? myLabel : '기준',
    b: b !== null && b === mine ? myLabel : '비교',
  }

  function renderResult(): ReactNode {
    if (error || isPending) return <TimetableStatus error={error} onRetry={() => void refetch()} />
    if (!isReady)
      return (
        <StateMessage
          mark
          className="mt-4"
          title={
            a !== null && a === b
              ? '서로 다른 시간표를 골라 주세요'
              : kind === 'groups'
                ? '비교할 반을 골라 주세요'
                : '비교할 선생님을 골라 주세요'
          }
        />
      )

    const failed = [first, second].find(({ isError }) => isError)
    if (failed) {
      const isMyError =
        failed.error instanceof WeeklyRequestError && [401, 403, 409].includes(failed.error.status)
      if (isMyError)
        return (
          <StateMessage
            isError
            className="mt-4"
            title="내 수업을 찾지 못했어요"
            description="'나' 대신 선생님 목록에서 이름을 골라 주세요"
          />
        )
      return (
        <TimetableStatus
          error={failed.error}
          onRetry={() => {
            for (const query of [first, second]) if (query.isError) void query.refetch()
          }}
        />
      )
    }
    if (!first.data || !second.data) return <TimetableStatus error={null} onRetry={() => {}} />

    const days = compareDays(first.data.gridDays, second.data.gridDays)
    if (days.every(({ off }) => off))
      return (
        <StateMessage
          mark
          className="mt-4"
          title="이 주에는 수업이 없어요"
          description={holidayNames(days)}
        />
      )

    const day =
      days.find(({ date }) => date === pickedDay) ??
      days.find(({ date }) => date === today) ??
      days[0]!
    const counts = countSlots(days)
    const prefix = week === currentWeek ? '이번 주 ' : ''

    return (
      <>
        <div className="mt-3 lg:hidden">
          <div role="group" aria-label="요일" className="flex border-b border-line">
            {days.map(({ date }) => (
              <button
                key={date}
                type="button"
                aria-pressed={date === day.date}
                onClick={() => setPickedDay(date)}
                className={cn(
                  '-mb-px min-h-11 flex-1 cursor-pointer border-b-2 text-sm whitespace-nowrap',
                  date === day.date
                    ? 'border-fg font-medium text-fg'
                    : 'border-transparent text-fg-muted',
                )}
              >
                {weekdayLabel(date)}
                {date === today && ' · 오늘'}
              </button>
            ))}
          </div>
          <div className="mt-3">
            {day.off ? (
              <StateMessage mark title="둘 다 수업이 없는 날이에요" description={day.holiday} />
            ) : (
              <CompareDayTable day={day} kind={kind} names={names} />
            )}
          </div>
          <div className="mt-2">
            <Legend kind={kind} />
          </div>
        </div>

        <div className="mt-4 hidden flex-col gap-4 lg:flex">
          <Legend kind={kind} />
          {kind === 'groups' ? (
            <CompareGroupTables days={days} names={names} labels={labels} today={today} />
          ) : (
            <CompareTeacherTable days={days} names={names} periods={periods} today={today} />
          )}
        </div>
        <p className="mt-3 text-xs leading-[1.4] break-keep text-fg-secondary">
          {kind === 'groups'
            ? `${prefix}같은 수업 ${counts.same}칸 · 둘 다 빈 시간 ${counts.free}칸`
            : `${prefix}둘 다 수업 없는 시간 ${counts.free}칸. 협의나 회의 시간을 잡을 때 참고하세요.`}
        </p>
      </>
    )
  }

  const back =
    kind === 'groups' ? '/weekly' : params.get('a') === 'me' ? '/teacher/me' : '/weekly/teachers'

  return (
    <section className="mt-2 md:mt-0">
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:gap-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-[17px] whitespace-nowrap leading-[1.4] font-bold tracking-[-0.01em] md:text-2xl">
            시간표 비교
          </h1>
          <Link
            to={`${back}?${new URLSearchParams({ week, ...(typeof a === 'number' && { id: String(a) }) })}`}
            className="order-first -ml-3 flex size-11 items-center justify-center rounded-md hover:bg-subtle md:hidden"
          >
            <span className="sr-only">시간표로 돌아가기</span>
            <span
              aria-hidden="true"
              className="size-2.5 translate-x-0.5 -rotate-45 border-t-2 border-l-2"
            />
          </Link>
          <div className="-mr-3 ml-auto md:hidden">
            <WeekNavigation week={week} currentWeek={currentWeek} onChange={setWeek} />
          </div>
        </div>
        <div className="flex min-w-0 items-center gap-1">
          <TargetSelect
            label={labels.a}
            value={a}
            options={options}
            onChange={(id) => choose({ a: id })}
          />
          <button
            type="button"
            aria-label="양쪽 바꾸기"
            disabled={a === null || b === null}
            onClick={() => choose({ a: String(b), b: String(a) })}
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-base text-fg-secondary hover:bg-subtle disabled:cursor-default disabled:opacity-50 md:size-9"
          >
            <SwapIcon />
          </button>
          <TargetSelect
            label={labels.b}
            value={b}
            options={options}
            onChange={(id) => choose({ b: id })}
          />
        </div>
        <div className="ml-auto hidden md:block">
          <WeekNavigation week={week} currentWeek={currentWeek} onChange={setWeek} />
        </div>
      </div>
      {renderResult()}
    </section>
  )
}
