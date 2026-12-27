import { useRef, useState, type ReactNode } from 'react'
import { cn } from '@timecode/ui'
import { targetLabels, type TargetOption, type TimetableTarget } from '../timetable-targets'
import { useSheetDrag } from '../use-sheet-drag'
import { useTargets } from '../use-targets'
import { SheetHandle } from './SheetHandle'
import { WeeklyTabs } from './StudentNavigation'
import { WeeklyQueryStatus } from './WeeklyQueryStatus'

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

type Props = {
  target: TimetableTarget
  selectedId: number | null
  onChoose: (id: number) => void
  /** 여는 버튼 안의 내용 */
  children: ReactNode
  /** 화면 낭독기용 버튼 이름 */
  label?: string
  className?: string
}

/** 학급·선생님·교실 고르기 (Figma WEB/M 대상 검색 시트) */
export function TargetPicker({ target, selectedId, onChoose, children, label, className }: Props) {
  const [search, setSearch] = useState('')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const { reset, handleProps } = useSheetDrag(dialogRef)
  const { data: options, isPending, isError, error, refetch } = useTargets(target)
  const labels = targetLabels[target]
  const searchText = search.trim().toLowerCase()
  const groups = groupOptions(options ?? [], searchText)
  // 선생님은 많아서 검색을 두고 과목을 접어 둔다. 학급과 교실은 한눈에 보인다
  const isLong = target === 'teachers'

  function chooseTarget(id: number) {
    onChoose(id)
    dialogRef.current?.close()
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={label}
        onClick={() => dialogRef.current?.showModal()}
        className={cn(
          'flex min-w-0 cursor-pointer flex-wrap items-center gap-x-1.5 rounded-md text-left hover:bg-subtle active:bg-line',
          className,
        )}
      >
        {children}
        <span
          aria-hidden="true"
          className="mx-1.5 size-2 shrink-0 -translate-y-0.5 rotate-45 border-r-2 border-b-2 text-fg-secondary"
        />
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="timetable-picker-title"
        onClose={() => {
          reset()
          setSearch('')
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close()
        }}
        className="fixed inset-x-0 top-auto bottom-0 m-0 h-[85dvh] max-h-[85dvh] w-full max-w-none overflow-hidden rounded-t-xl bg-surface p-0 text-fg backdrop:bg-fg/35 motion-safe:transition-transform motion-safe:duration-150 md:inset-0 md:m-auto md:h-auto md:max-w-[420px] md:rounded-xl md:border md:border-line"
      >
        <div className="flex max-h-[85dvh] min-h-full flex-col px-5 pb-6 md:min-h-0 md:px-6 md:pt-3">
          <SheetHandle {...handleProps} />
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

          {isLong && (
            <input
              type="search"
              aria-label={labels.search}
              placeholder={labels.search}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="mt-3 h-11 w-full shrink-0 rounded-md border border-line-strong bg-surface px-3 text-base text-fg placeholder:text-fg-muted focus-visible:outline-2 focus-visible:outline-brand-500 md:text-sm"
            />
          )}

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
                  !isLong ||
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
                      aria-label={member.short && member.name}
                      aria-pressed={selectedId === member.id}
                      onClick={() => chooseTarget(member.id)}
                      className={cn(
                        'min-h-11 min-w-11 max-w-full cursor-pointer rounded-md border px-3 text-sm wrap-anywhere',
                        selectedId === member.id
                          ? 'border-fg bg-fg text-surface'
                          : 'border-line-strong text-fg hover:bg-subtle',
                      )}
                    >
                      {member.short ?? member.name}
                    </button>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </div>
      </dialog>
    </>
  )
}
