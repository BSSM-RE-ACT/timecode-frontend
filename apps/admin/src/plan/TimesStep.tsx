import { useState } from 'react'
import { cn } from '@timecode/ui'
import { Select } from '../timetable/Select'
import { cardsOf, DAYS, PERIODS, slotName, slotOf, type Plan } from './model'
import type { PlanStore } from './usePlan'
import type { PlanData } from './usePlanData'

type Props = { plan: Plan; store: PlanStore; data: PlanData }

/** 학교 전체가 쉬는 시간과 교사마다 수업할 수 없는 시간 */
export function TimesStep({ plan, store, data }: Props) {
  const [teacherId, setTeacherId] = useState(0)
  const closed = new Set(plan.closed)
  const off = new Set(teacherId ? plan.teacherOff[teacherId] : plan.closed)
  const teaching = new Map<number, number>()
  for (const { lesson, size } of cardsOf(plan.lessons))
    for (const t of lesson.teacherIds) teaching.set(t, (teaching.get(t) ?? 0) + size)
  const limited = data.teachers.filter((t) => plan.teacherOff[t.id]?.length)

  const set = (slots: number[], on: boolean) => {
    const next = [...new Set([...off, ...slots])].filter((s) => on || !slots.includes(s))
    next.sort((a, b) => a - b)
    store.set(
      teacherId
        ? { ...plan, teacherOff: { ...plan.teacherOff, [teacherId]: next } }
        : { ...plan, closed: next },
    )
  }
  const toggle = (slots: number[]) => set(slots, !slots.every((s) => off.has(s)))
  const days = Array.from({ length: DAYS }, (_, i) => i + 1)
  const periods = Array.from({ length: PERIODS }, (_, i) => i + 1)
  const head = 'block h-9 w-full rounded text-[13px] text-fg-secondary hover:bg-subtle'

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <Select
          aria-label="누구의 시간"
          value={teacherId}
          onChange={(e) => setTeacherId(Number(e.target.value))}
        >
          <option value={0}>학교 전체</option>
          {data.teachers
            .filter((t) => teaching.has(t.id) || plan.teacherOff[t.id]?.length)
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({teaching.get(t.id) ?? 0}시간)
              </option>
            ))}
        </Select>
        <p className="text-sm text-fg-secondary">
          {teacherId
            ? '이 선생님이 수업할 수 없는 칸을 눌러 주세요.'
            : '모든 학급이 수업하지 않는 칸을 눌러 주세요.'}{' '}
          요일이나 교시를 누르면 한 줄이 한꺼번에 바뀌어요.
        </p>
      </div>
      <table className="w-full max-w-xl table-fixed border-separate border-spacing-1">
        <thead>
          <tr>
            <th className="w-16" aria-label="교시" />
            {days.map((d) => (
              <th key={d} className="font-normal">
                <button
                  type="button"
                  className={head}
                  onClick={() => toggle(periods.map((p) => slotOf(d, p)))}
                >
                  {slotName(slotOf(d, 1))[0]}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {periods.map((p) => (
            <tr key={p}>
              <th className="font-normal">
                <button
                  type="button"
                  className={head}
                  onClick={() => toggle(days.map((d) => slotOf(d, p)))}
                >
                  {p}교시
                </button>
              </th>
              {days.map((d) => {
                const slot = slotOf(d, p)
                const school = teacherId > 0 && closed.has(slot)
                const on = off.has(slot)
                return (
                  <td key={d}>
                    <button
                      type="button"
                      aria-label={slotName(slot)}
                      aria-pressed={on}
                      disabled={school}
                      onClick={() => toggle([slot])}
                      className={cn(
                        'block h-9 w-full rounded border text-xs',
                        on || school
                          ? 'border-line-strong bg-line text-fg-secondary'
                          : 'border-line-strong bg-canvas hover:bg-subtle',
                      )}
                    >
                      {school ? '전체' : on ? '안 됨' : ''}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {limited.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-fg-muted">시간을 정한 교사</span>
          {limited.map((t) => (
            <button
              key={t.id}
              type="button"
              className="h-8 rounded-md border border-line-strong px-2.5 hover:bg-subtle"
              onClick={() => setTeacherId(t.id)}
            >
              {t.name}{' '}
              <span className="font-mono text-fg-muted">{plan.teacherOff[t.id]!.length}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
