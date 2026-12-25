import { offlineTeacherLabel } from '../offline-timetable'
import { useRef, useState, type PointerEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { WeeklyQueryStatus } from './WeeklyQueryStatus'
import { cn } from '@timecode/ui'
import {
  fetchTargets,
  retryWeeklyRequest,
  targetLabels,
  type PickerTarget,
  type TargetOption,
} from '../timetable-targets'
import { useWeek } from '../use-week'
import { WeeklyTabs } from './StudentNavigation'
import { WeekNavigation } from './WeekNavigation'
import { WeeklyTimetable } from './WeeklyTimetable'

function groupOptions(options: TargetOption[], search: string) {
  const groups = new Map<string, TargetOption[]>()

  for (const option of options) {
    const matchesName = option.name.toLowerCase().includes(search)

    for (const title of option.groups) {
      if (!matchesName && !title.toLowerCase().includes(search)) continue

      const group = groups.get(title)
      if (group) group.push(option)
      else groups.set(title, [option])
    }
  }

  return Array.from(groups)
}

export function WeeklyTargetPage({ target }: { target: PickerTarget }) {
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const { week, currentWeek, setWeek } = useWeek()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const pickerDrag = useRef<{ pointerId: number; startY: number } | null>(null)
  const {
    data: options,
    isPending,
    isError,
    error,
    refetch,
  } = useQuery({
    retry: retryWeeklyRequest,
    queryKey: ['timetable-targets', target],
    queryFn: ({ signal }) => fetchTargets(target, signal),
  })

  const labels = targetLabels[target]
  const selected = options?.find(({ id }) => id === selectedId)
  const searchText = search.trim().toLowerCase()
  const groups = groupOptions(options ?? [], searchText)

  function chooseTarget(id: number) {
    setSelectedId(id)
    dialogRef.current?.close()
  }

  function resetPickerDrag() {
    pickerDrag.current = null
    const dialog = dialogRef.current
    if (dialog) {
      dialog.style.transitionDuration = ''
      dialog.style.transform = ''
    }
  }

  function startPickerDrag(event: PointerEvent<HTMLDivElement>) {
    const dialog = dialogRef.current
    if (!dialog || !event.isPrimary || event.button !== 0) return

    pickerDrag.current = { pointerId: event.pointerId, startY: event.clientY }
    event.currentTarget.setPointerCapture(event.pointerId)
    dialog.style.transitionDuration = '0ms'
  }

  function movePickerDrag(event: PointerEvent<HTMLDivElement>) {
    const drag = pickerDrag.current
    const dialog = dialogRef.current
    if (!dialog || drag?.pointerId !== event.pointerId) return

    const distance = Math.max(0, event.clientY - drag.startY)
    dialog.style.transform = `translateY(${distance}px)`
  }

  function finishPickerDrag(event: PointerEvent<HTMLDivElement>) {
    const drag = pickerDrag.current
    if (drag?.pointerId !== event.pointerId) return

    const shouldClose = event.type === 'pointerup' && event.clientY - drag.startY >= 64
    resetPickerDrag()
    if (shouldClose) dialogRef.current?.close()
  }

  return (
    <section className="mt-4 md:mt-0">
      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-4">
        <h1 className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 text-xl font-bold tracking-[-0.01em] md:justify-start md:text-2xl">
          <span className={selected ? 'md:sr-only' : undefined}>{labels.name} 시간표</span>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={selected ? `${selected.name}, ${labels.name} 변경` : undefined}
            onClick={() => dialogRef.current?.showModal()}
            className={cn(
              'flex min-h-11 min-w-0 cursor-pointer flex-wrap items-center gap-x-1 rounded-md px-2 text-left hover:bg-subtle active:bg-line',
              selected ? 'text-sm font-medium md:text-2xl md:font-bold' : 'text-sm font-medium',
            )}
          >
            <span className="wrap-anywhere">{selected?.name ?? `${labels.name} 선택`}</span>
            {selected?.subtitle && (
              <span className="hidden wrap-anywhere text-fg-muted md:inline">
                {selected.subtitle}
              </span>
            )}
            <span
              aria-hidden="true"
              className="mx-1.5 size-2 shrink-0 -translate-y-0.5 rotate-45 border-r-2 border-b-2 text-fg-secondary"
            />
          </button>
        </h1>
        <WeekNavigation week={week} currentWeek={currentWeek} onChange={setWeek} />
      </div>

      {selected ? (
        <WeeklyTimetable
          label={target === 'teachers' ? offlineTeacherLabel(selected.name) : selected.name}
          target={target}
          targetId={selected.id}
          week={week}
        />
      ) : (
        <p className="mt-3 text-sm text-fg-secondary">{labels.instruction}</p>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby="timetable-picker-title"
        onClose={() => {
          resetPickerDrag()
          setSearch('')
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close()
        }}
        className="fixed inset-x-0 top-auto bottom-0 m-0 h-[85dvh] max-h-[85dvh] w-full max-w-none overflow-hidden rounded-t-xl bg-surface p-0 text-fg backdrop:bg-fg/35 motion-safe:transition-transform motion-safe:duration-150 md:inset-0 md:m-auto md:h-auto md:max-w-[420px] md:rounded-xl md:border md:border-line"
      >
        <div className="flex max-h-[85dvh] min-h-full flex-col px-5 pb-6 md:min-h-0 md:px-6 md:pt-3">
          <div
            aria-hidden="true"
            onPointerDown={startPickerDrag}
            onPointerMove={movePickerDrag}
            onPointerUp={finishPickerDrag}
            onPointerCancel={finishPickerDrag}
            onLostPointerCapture={finishPickerDrag}
            className="-mx-5 flex h-7 shrink-0 cursor-grab touch-none justify-center pt-2.5 select-none active:cursor-grabbing md:hidden"
          >
            <span className="h-1 w-9 rounded-full bg-line-strong" />
          </div>
          <div className="relative shrink-0">
            <WeeklyTabs />
            <h2
              id="timetable-picker-title"
              className="sr-only md:not-sr-only md:py-3 md:pr-12 md:font-semibold"
            >
              {labels.name} 선택
            </h2>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="absolute -top-0.5 right-0 flex min-h-11 cursor-pointer items-center text-sm text-fg-secondary"
            >
              닫기
            </button>
          </div>

          <input
            type="search"
            aria-label={labels.search}
            placeholder={labels.search}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="mt-3 h-11 w-full shrink-0 rounded-md border border-line-strong bg-surface px-3 text-base text-fg placeholder:text-fg-muted focus-visible:outline-2 focus-visible:outline-brand-500 md:text-sm"
          />

          <div className="mt-2 min-h-0 overflow-y-auto overscroll-contain">
            {(isPending || isError) && (
              <WeeklyQueryStatus
                label={labels.name + ' 목록'}
                error={error}
                onRetry={() => void refetch()}
              />
            )}
            {options && groups.length === 0 && (
              <p className="py-4 text-sm text-fg-secondary" role="status">
                {options.length ? '검색 결과가 없어요.' : labels.empty}
              </p>
            )}
            {groups.map(([title, members], index) => (
              <details
                key={`${title}:${searchText}`}
                open={
                  target === 'rooms' ||
                  Boolean(searchText) ||
                  index === 0 ||
                  members.some(({ id }) => id === selectedId)
                }
                className="group border-b border-line"
              >
                <summary className="flex min-h-[53px] cursor-pointer list-none items-center gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
                  <span className="wrap-anywhere">{title}</span>
                  <span className="shrink-0 font-mono text-[11px] text-fg-muted">
                    {members.length}
                    {labels.countUnit}
                  </span>
                  <span
                    aria-hidden="true"
                    className="ml-auto text-base text-fg-muted group-open:hidden"
                  >
                    +
                  </span>
                  <span
                    aria-hidden="true"
                    className="ml-auto hidden text-base text-fg-muted group-open:inline"
                  >
                    −
                  </span>
                </summary>
                <div className="flex flex-wrap gap-2 border-t border-line pt-3 pb-4">
                  {members.map((member) => (
                    <button
                      key={member.id}
                      type="button"
                      aria-pressed={selectedId === member.id}
                      onClick={() => chooseTarget(member.id)}
                      className={cn(
                        'min-h-11 min-w-11 max-w-full cursor-pointer rounded-md border px-3 text-sm wrap-anywhere',
                        selectedId === member.id
                          ? 'border-fg bg-fg text-surface'
                          : 'border-line-strong text-fg hover:bg-subtle',
                      )}
                    >
                      {member.name}
                    </button>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </div>
      </dialog>
    </section>
  )
}
