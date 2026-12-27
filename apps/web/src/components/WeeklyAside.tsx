import { periodName } from '@timecode/api'
import { blockKeys, type CellChange } from '../cell-changes'
import {
  joinNames,
  periodLabel,
  type Block,
  type ChangedBlock,
  type nowLessons,
} from '../timetable-grid'
import type { TimetableTarget } from '../timetable-targets'
import { weekdayLabel } from '../weekly-date'

type NowLessons = NonNullable<ReturnType<typeof nowLessons>>

const subjects = (block: Block) => joinNames(block, 'subject') || '과목 미등록'
const isChanged = (block: Block) => block.lessons.some(({ change }) => change)

/** 모바일: 표 위 한 줄 */
export function NowBar({ current, next }: NowLessons) {
  return (
    <div className="mt-4 flex items-center gap-2 rounded-lg border border-line px-3 py-2.5 text-xs leading-[1.4] text-fg-secondary lg:hidden">
      {current && (
        <>
          <span className="shrink-0 text-brand-600">지금</span>
          <span className="text-sm font-medium text-fg">
            {periodName(current.period.number)} {subjects(current.block)}
          </span>
          <span className="shrink-0">{joinNames(current.block, 'teacher')}</span>
        </>
      )}
      {next && (
        <span className={`ml-auto text-right ${isChanged(next) ? 'text-changed-fg' : ''}`}>
          다음 {!current && `${periodName(next.start)} `}
          {subjects(next)}
          {isChanged(next) && ' · 변경'}
        </span>
      )}
    </div>
  )
}

/** PC: 표 오른쪽 카드 */
export function NowCard({ current, next }: NowLessons) {
  return (
    <section
      aria-label="지금 수업"
      className="hidden flex-col gap-1.5 rounded-lg border border-line p-4 lg:flex"
    >
      {current && (
        <>
          <p className="text-xs leading-[1.4] text-brand-600">
            지금 · {periodName(current.period.number)} · {current.period.end}까지
          </p>
          <p className="text-[17px] leading-[1.4] font-bold tracking-[-0.01em]">
            {subjects(current.block)}
          </p>
          <p className="text-sm leading-[1.5] text-fg-secondary">
            {[joinNames(current.block, 'teacher'), joinNames(current.block, 'room')]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </>
      )}
      {next && (
        <p
          className={`flex flex-wrap items-center gap-x-1.5 text-sm font-medium ${current ? 'border-t border-line pt-1.5' : ''}`}
        >
          <span className="text-xs font-normal text-fg-muted">다음</span>
          {periodName(next.start)} {subjects(next)}
          {isChanged(next) && <span className="text-xs font-normal text-changed-fg">변경</span>}
        </p>
      )}
    </section>
  )
}

export function WeekStats({
  title,
  hours,
  changed,
  cancelled,
}: {
  title: string
  hours: number
  changed: number
  cancelled: number
}) {
  return (
    <section className="hidden lg:block">
      <h2 className="border-b border-line pb-2.5 text-[17px] leading-[1.4] font-bold tracking-[-0.01em]">
        {title}
      </h2>
      <dl className="flex border-b border-line">
        <div className="flex-1 py-3">
          <dt className="text-xs text-fg-muted">수업</dt>
          <dd className="font-mono text-xl font-medium">{hours}</dd>
        </div>
        <div className="flex-1 border-l border-line py-3 pl-4">
          <dt className="text-xs text-fg-muted">변경</dt>
          <dd className={`font-mono text-xl font-medium ${changed ? 'text-changed-fg' : ''}`}>
            {changed}
          </dd>
        </div>
        <div className={`flex-1 border-l border-line py-3 pl-4 ${cancelled ? 'bg-cancel-bg' : ''}`}>
          <dt className="text-xs text-fg-muted">휴강</dt>
          <dd className={`font-mono text-xl font-medium ${cancelled ? 'text-cancel-fg' : ''}`}>
            {cancelled}
          </dd>
        </div>
      </dl>
    </section>
  )
}

export function ChangedLessons({
  blocks,
  target,
  title,
  cells = [],
}: {
  blocks: ChangedBlock[]
  target: TimetableTarget
  title: string
  /** 변경 사유. 로그인한 교직원에게만 있다 */
  cells?: CellChange[]
}) {
  const memos = new Map(cells.map(({ key, memo }) => [key, memo]))
  const memoOf = (block: ChangedBlock) =>
    blockKeys(block, block.date)
      .map((key) => memos.get(key))
      .find(Boolean)
  return (
    <section className={blocks.length === 0 ? 'hidden lg:block' : undefined}>
      <h2 className="flex items-baseline gap-1.5 border-b border-line pb-2.5 text-[17px] leading-[1.4] font-bold tracking-[-0.01em]">
        {title}
        <span className="font-mono text-[13px] font-medium text-fg-muted">{blocks.length}</span>
      </h2>
      {blocks.length === 0 && <p className="py-3 text-sm text-fg-secondary">바뀐 수업이 없어요.</p>}
      <ul>
        {blocks.map((block) => (
          <li
            key={`${block.date}:${block.start}`}
            className="flex flex-col gap-1 border-b border-line py-3"
          >
            <p className="font-mono text-[11px] leading-[1.3] text-fg-muted">
              {weekdayLabel(block.date)} {Number(block.date.slice(8))} · {periodLabel(block)}
            </p>
            {block.lessons.map(
              ({ change, group, status }, index) =>
                change && (
                  <p
                    key={index}
                    className="flex flex-wrap gap-x-1.5 text-sm leading-[1.5] wrap-anywhere"
                  >
                    {target !== 'groups' && <span className="font-medium">{group}</span>}
                    {change.about && <span>{change.about}</span>}
                    {change.from ? (
                      <>
                        <s className="text-fg-muted">{change.from}</s>
                        <span aria-hidden="true" className="text-fg-muted">
                          →
                        </span>
                        <span
                          className={`font-medium ${status === 'cancelled' ? 'text-cancel-fg' : ''}`}
                        >
                          {change.to}
                        </span>
                      </>
                    ) : (
                      <span className="font-medium">{change.to}</span>
                    )}
                  </p>
                ),
            )}
            {memoOf(block) && (
              <p className="text-xs leading-[1.4] wrap-anywhere text-fg-secondary">
                {memoOf(block)}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
