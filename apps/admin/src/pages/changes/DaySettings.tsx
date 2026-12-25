import { useState, type ReactNode } from 'react'
import { Button } from '@timecode/ui'
import { shortDate } from '../../schedule/dates'
import { request } from '../../schedule/http'
import {
  useDaySchedules,
  useHolidays,
  usePeriodSets,
  useScheduleMutation,
} from '../../schedule/queries'
import { showSnackbar } from '../../schedule/snackbarStore'
import { useUndo } from '../../schedule/useUndo'
import { Field, FieldGroup, inputClass, Segmented } from './fields'

const HOLIDAY = 0
type Day = { date: string; path: 'holidays' | 'day-schedules'; label: string; tag: string }

/** 하루 전체에 걸리는 것: 휴일과 그날 교시표(단축·시험) */
export function DaySettings({
  kindField,
  initialDate,
}: {
  kindField: ReactNode
  initialDate: string
}) {
  const holidays = useHolidays()
  const schedules = useDaySchedules()
  const sets = usePeriodSets()
  const { undo } = useUndo()
  const undoAction = { label: '되돌리기', run: () => undo.mutate(undefined) }

  const [date, setDate] = useState(initialDate)
  const [setId, setSetId] = useState(HOLIDAY)
  const [name, setName] = useState('')

  // 등록 안 한 날은 기본 교시표라 고를 필요가 없다
  const special = sets.data?.filter((s) => s.name !== '기본') ?? []
  const nameOf = (id: number) => sets.data?.find((s) => s.id === id)?.name ?? '?'

  const add = useScheduleMutation(
    () =>
      setId === HOLIDAY
        ? request('POST', '/api/admin/holidays', { date, name: name.trim() })
        : request('POST', '/api/admin/day-schedules', { date, period_set_id: setId }),
    () => {
      showSnackbar(
        `${shortDate(date)} ${setId === HOLIDAY ? '휴일을' : '교시표를'} 등록했어요`,
        undoAction,
      )
      setName('')
    },
  )
  const remove = useScheduleMutation(
    (day: Day) => request('DELETE', `/api/admin/${day.path}/${day.date}`),
    (_, day) => showSnackbar(`${shortDate(day.date)} 일정을 지웠어요`, undoAction),
  )

  const days: Day[] = [
    ...(holidays.data ?? []).map((h): Day => ({
      date: h.date,
      path: 'holidays',
      label: h.name,
      tag: '종일',
    })),
    ...(schedules.data ?? []).map((d): Day => ({
      date: d.date,
      path: 'day-schedules',
      label: `${nameOf(d.period_set_id)} 교시표`,
      tag: '교시표',
    })),
  ].sort((a, b) => a.date.localeCompare(b.date))
  const failed = holidays.isError || schedules.isError || sets.isError
  const loading = holidays.isPending || schedules.isPending || sets.isPending

  return (
    <div className="flex flex-col gap-8 lg:flex-row lg:gap-12">
      <form
        className="flex w-full shrink-0 flex-col gap-6 lg:w-[440px]"
        onSubmit={(e) => {
          e.preventDefault()
          add.mutate(undefined)
        }}
      >
        {kindField}
        <Field label="날짜">
          <input
            type="date"
            required
            className={inputClass}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
        <FieldGroup label="적용">
          <Segmented
            value={setId}
            onChange={setSetId}
            options={[
              { value: HOLIDAY, label: '휴일' },
              ...special.map((s) => ({ value: s.id, label: `${s.name} 교시표` })),
            ]}
          />
        </FieldGroup>
        {setId === HOLIDAY && (
          <Field label="휴일 이름">
            <input
              className={inputClass}
              value={name}
              placeholder="예: 재량휴업일"
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
        )}
        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={add.isPending || !date || (setId === HOLIDAY && !name.trim())}
          >
            등록
          </Button>
        </div>
      </form>

      <section className="flex min-w-0 flex-1 flex-col gap-2.5">
        <h2 className="text-[17px] leading-[1.4] font-bold tracking-[-0.01em] text-fg">
          등록된 휴일·교시표
        </h2>
        {failed ? (
          <p className="text-sm text-fg-muted">목록을 불러오지 못했어요.</p>
        ) : loading ? (
          <p className="text-sm text-fg-muted">불러오는 중…</p>
        ) : days.length === 0 ? (
          <p className="text-sm text-fg-muted">등록된 날이 없어요. 모든 날에 기본 교시표를 써요.</p>
        ) : (
          <ul className="border-t border-line-strong text-sm text-fg">
            {days.map((d) => (
              <li
                key={d.path + d.date}
                className="flex items-center gap-4 border-b border-line py-3"
              >
                <span className="w-20 shrink-0">{shortDate(d.date)}</span>
                <span className="min-w-0 flex-1">{d.label}</span>
                <span className="text-xs text-fg-secondary">{d.tag}</span>
                <button
                  type="button"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(d)}
                  className="text-[13px] font-medium text-fg-secondary hover:text-fg"
                >
                  삭제
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs leading-[1.4] text-fg-muted">
          휴일이면 그날 수업이 모두 비고, 교시표에 없는 교시의 수업은 빠져요.
        </p>
      </section>
    </div>
  )
}
