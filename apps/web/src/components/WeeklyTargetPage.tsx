import { useSearchParams } from 'react-router'
import { cn } from '@timecode/ui'
import { offlineTeacherLabel } from '../offline-timetable'
import { targetLabels, type PickerTarget } from '../timetable-targets'
import { StateMessage } from './StateMessage'
import { useTargets } from '../use-targets'
import { TargetPicker } from './TargetPicker'
import { WeeklyTimetable } from './WeeklyTimetable'

export function WeeklyTargetPage({ target }: { target: PickerTarget }) {
  // 고른 대상을 주소에 둬서 새로고침하거나 비교 화면에서 돌아와도 그대로다
  const [params, setParams] = useSearchParams()
  const { data: options } = useTargets(target)
  const labels = targetLabels[target]
  const selected = options?.find(({ id }) => String(id) === params.get('id'))

  function choose(id: number) {
    const next = new URLSearchParams(params)
    next.set('id', String(id))
    setParams(next, { preventScrollReset: true })
  }

  return (
    <WeeklyTimetable
      title={
        <h1 className="flex min-w-0 flex-wrap items-center gap-x-2 text-xl font-bold tracking-[-0.01em] md:text-2xl">
          <span className={selected ? 'sr-only' : undefined}>{labels.name} 시간표</span>
          <TargetPicker
            target={target}
            selectedId={selected?.id ?? null}
            onChoose={choose}
            label={selected ? `${selected.name}, ${labels.name} 변경` : undefined}
            className={cn('min-h-11', selected ? 'font-bold' : 'px-2 text-sm font-medium')}
          >
            <span className="wrap-anywhere">{selected?.name ?? `${labels.name} 선택`}</span>
            {selected?.subtitle && (
              <span className="wrap-anywhere text-fg-muted">{selected.subtitle}</span>
            )}
          </TargetPicker>
        </h1>
      }
      label={
        selected && target === 'teachers'
          ? offlineTeacherLabel(selected.name)
          : (selected?.name ?? '')
      }
      target={target}
      targetId={selected?.id ?? null}
    >
      <StateMessage className="mt-4" title={labels.instruction} />
    </WeeklyTimetable>
  )
}
