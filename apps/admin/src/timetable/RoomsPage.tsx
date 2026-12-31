import { useMemo, useState } from 'react'
import { blockOf, periodName } from '@timecode/api'
import { cn } from '@timecode/ui'
import { TABS } from '../layout/nav'
import { Page } from '../layout/Page'
import { addDays, dayName, today } from '../schedule/dates'
import { useBoard } from '../schedule/queries'
import { errorText, useFreeRooms } from './api'
import { cellTip, indexBoard, slotKey } from './board'
import { Select } from './Select'
import { LoadError, Skeleton } from './States'
import { TipLayer } from './TipLayer'
import { BLOCK_PERIODS, columnsOf, PERIODS, shortPeriod, slotLabel } from './week'
import { useWeek } from './useWeek'
import { WeekNav } from './WeekNav'

/** 특별실 사용 현황과 빈 특별실 찾기 (TCF-11) */
export function RoomsPage() {
  const [week, setWeek] = useWeek()
  const query = useBoard(week)
  const now = today()
  const [dayIndex, setDayIndex] = useState(() => {
    const i = [0, 1, 2, 3, 4].findIndex((n) => addDays(week, n) === now)
    return Math.max(i, 0)
  })
  const [period, setPeriod] = useState(1)
  const date = addDays(week, dayIndex)

  const board = query.data
  const index = useMemo(() => (board ? indexBoard(board) : null), [board])
  const periods = board ? columnsOf(board) : PERIODS
  const rooms = board?.rooms.filter((r) => r.is_special) ?? []

  return (
    <Page
      title="특별실"
      description="실습실·음악실 등 사용 현황과 빈 시간"
      tabs={TABS.timetable}
      actions={<WeekNav week={week} onChange={setWeek} />}
    >
      {query.isError ? (
        <LoadError error={query.error} onRetry={() => query.refetch()} />
      ) : !board || !index ? (
        <Skeleton />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-fg-muted">빈 특별실 찾기</span>
            <Select
              aria-label="요일"
              value={dayIndex}
              onChange={(e) => setDayIndex(Number(e.target.value))}
            >
              {board.days.map((d, i) => (
                <option key={d.date} value={i}>
                  {dayName(d.date)} {Number(d.date.slice(8))}
                </option>
              ))}
            </Select>
            <Select
              aria-label="교시"
              value={period}
              onChange={(e) => setPeriod(Number(e.target.value))}
            >
              {[...PERIODS, ...BLOCK_PERIODS].map((n) => (
                <option key={n} value={n}>
                  {periodName(n)}
                </option>
              ))}
            </Select>
            <FreeRooms date={date} period={period} />
          </div>

          {rooms.length === 0 ? (
            <p className="border-y border-line py-16 text-center text-sm text-fg-muted">
              등록된 특별실이 없어요.
            </p>
          ) : (
            <div className="overflow-x-auto border-t border-line">
              <table className="w-full min-w-[1140px] table-fixed border-separate border-spacing-0">
                <colgroup>
                  <col className="w-[100px]" />
                </colgroup>
                <thead>
                  <tr>
                    <th rowSpan={2} className="sticky left-0 z-10 border-b border-line bg-canvas">
                      <span className="sr-only">특별실</span>
                    </th>
                    {board.days.map((d) => (
                      <th
                        key={d.date}
                        scope="colgroup"
                        colSpan={periods.length}
                        className="h-7 border-l border-l-line-strong px-1.5 text-left text-xs font-medium text-fg"
                      >
                        {dayName(d.date)} {Number(d.date.slice(8))}
                      </th>
                    ))}
                  </tr>
                  <tr>
                    {board.days.flatMap((d) =>
                      periods.map((n) => (
                        <th
                          key={slotKey(d.date, n)}
                          scope="col"
                          aria-label={slotLabel(d.date, n)}
                          className={cn(
                            'h-6 border-b border-line text-center font-mono text-[11px] font-normal whitespace-nowrap text-fg-muted',
                            n === 1 ? 'border-l border-l-line-strong' : 'border-l border-l-line',
                            d.date === date && n === period && 'font-medium text-brand-500',
                          )}
                        >
                          {shortPeriod(n)}
                        </th>
                      )),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rooms.map((room) => {
                    const cells = index.byRoom.get(room.id)
                    return (
                      <tr key={room.id}>
                        <th
                          scope="row"
                          className="sticky left-0 z-10 border-b border-line bg-canvas text-left"
                        >
                          <p className="truncate text-[13px] leading-[1.4] font-medium text-fg">
                            {room.name}
                          </p>
                          <p className="font-mono text-[11px] leading-[1.3] font-normal text-fg-muted">
                            주 {cells?.size ?? 0}시간
                          </p>
                        </th>
                        {board.days.flatMap((d) =>
                          periods.map((n) => {
                            const list = cells?.get(slotKey(d.date, n)) ?? []
                            const slot = slotLabel(d.date, n)
                            const changed = list.some((c) => c.status === 'changed')
                            return (
                              <td
                                key={slotKey(d.date, n)}
                                tabIndex={list.length ? 0 : undefined}
                                data-tip={
                                  list.map((c) => cellTip(index, c, slot)).join('\n') || undefined
                                }
                                className={cn(
                                  'h-[45px] border-b border-line p-0 text-center font-mono text-[11px] text-fg',
                                  !changed &&
                                    (n === 1
                                      ? 'border-l border-l-line-strong'
                                      : 'border-l border-l-line'),
                                  list.length > 0 && 'bg-subtle',
                                  changed && 'border-l-2 border-l-changed bg-changed-bg',
                                  d.date === date && n === period && 'bg-brand-50',
                                )}
                              >
                                {list[0] && (
                                  <span
                                    className={cn(
                                      blockOf(n)
                                        ? 'line-clamp-2 leading-[1.15] break-all'
                                        : 'whitespace-nowrap',
                                    )}
                                  >
                                    {index.groupCode(list[0].group_id)}
                                  </span>
                                )}
                                {list.length > 1 && (
                                  <span className="text-fg-muted">+{list.length - 1}</span>
                                )}
                              </td>
                            )
                          }),
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-fg-muted">
            회색 = 사용 중 (학반 표시), 노랑 = 변경된 수업, 흰 칸 = 비어 있음. 칸에 마우스를 올리면
            수업 상세.
          </p>
        </div>
      )}
      <TipLayer />
    </Page>
  )
}

function FreeRooms({ date, period }: { date: string; period: number }) {
  const { data, isError, error, isPlaceholderData } = useFreeRooms(date)
  if (isError) return <p className="text-[13px] text-cancel-fg">{errorText(error)}</p>
  if (!data || isPlaceholderData) return <p className="text-[13px] text-fg-muted">확인 중…</p>
  const slot = data.periods.find((p) => p.period_number === period)
  const text = data.day_off
    ? '수업이 없는 날이에요'
    : !slot
      ? '그날 교시표에 없는 교시예요'
      : slot.rooms.length
        ? `${slot.rooms.map((r) => r.name).join(', ')} 비어 있음`
        : '비어 있는 특별실이 없어요'
  return (
    <p role="status" className="text-sm font-medium text-fg">
      → {text}
    </p>
  )
}
