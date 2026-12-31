import type { BoardRead } from '@timecode/api'
import { cn } from '@timecode/ui'
import { dayName } from '../schedule/dates'
import { hasLesson, slotKey, type BoardIndex, type PlacedCell } from './board'
import { PERIODS, slotLabel, weekLabel } from './week'

const KEEP_COLOR = '[print-color-adjust:exact]'
/** 12개 반이 A4 가로 한 장에 들어가는 줄 높이(mm). 반이 더 많으면 줄을 낮춘다 */
const rowHeight = (rows: number) => Math.min(12.5, 150 / rows)

type Props = {
  board: BoardRead
  index: BoardIndex
  classes: BoardRead['groups']
  week: string
}

/** 여러 반의 한 주를 한 표에. 행 = 반, 열 = 요일별 1~7교시 (TCF-70) */
export function ClassOverview({ board, index, classes, week }: Props) {
  return (
    <section className="w-[277mm] break-after-page [page:overview] last:break-after-auto">
      <header className="mb-[4mm] flex items-baseline justify-between">
        <h2 className="text-[14pt] leading-none font-bold text-fg">학반 시간표</h2>
        <p className="font-mono text-[9.5pt] leading-none text-fg-secondary">
          {week.slice(0, 4)}. {weekLabel(week)}
        </p>
      </header>
      <table className="w-full table-fixed border-collapse border border-line-strong text-center text-fg print:w-[calc(100%-1px)]">
        <colgroup>
          <col className="w-[12mm]" />
        </colgroup>
        <thead>
          <tr>
            <th
              rowSpan={2}
              className={cn(
                'border border-line-strong bg-subtle text-[8pt] font-medium',
                KEEP_COLOR,
              )}
            >
              반
            </th>
            {board.days.map((d) => (
              <th
                key={d.date}
                scope="colgroup"
                colSpan={PERIODS.length}
                className={cn(
                  'h-[7mm] border-x border-b border-x-fg-muted border-b-line bg-subtle p-0 text-[9.5pt] font-medium',
                  KEEP_COLOR,
                )}
              >
                {dayName(d.date)} {Number(d.date.slice(8))}
                {d.day_off && ' (휴일)'}
              </th>
            ))}
          </tr>
          <tr>
            {board.days.flatMap((d) =>
              PERIODS.map((n) => (
                <th
                  key={slotKey(d.date, n)}
                  scope="col"
                  aria-label={slotLabel(d.date, n)}
                  className={cn(
                    'h-[6mm] border-r border-b border-b-line-strong bg-subtle p-0 font-mono text-[8pt] font-normal text-fg-secondary',
                    n === PERIODS.length ? 'border-r-fg-muted' : 'border-r-line',
                    KEEP_COLOR,
                  )}
                >
                  {n}
                </th>
              )),
            )}
          </tr>
        </thead>
        <tbody>
          {classes.map((g, i) => {
            const cells = index.byGroup.get(g.id)
            // 학년이 바뀌는 자리는 진한 선
            const newGrade = i > 0 && classes[i - 1]!.grade !== g.grade
            return (
              <tr
                key={g.id}
                className={cn('border-t', newGrade ? 'border-t-line-strong' : 'border-t-line')}
                style={{ height: `${rowHeight(classes.length)}mm` }}
              >
                <th
                  scope="row"
                  className={cn(
                    'border-r border-r-fg-muted bg-subtle p-0 font-mono text-[9pt] font-medium',
                    KEEP_COLOR,
                  )}
                >
                  {g.code}
                </th>
                {board.days.flatMap((d) =>
                  PERIODS.map((n) => {
                    const cell = cells?.get(slotKey(d.date, n))?.[0]
                    const marked = !!cell && cell.status !== 'normal'
                    return (
                      <td
                        key={slotKey(d.date, n)}
                        className={cn(
                          'relative overflow-hidden border-r p-0 align-middle',
                          n === PERIODS.length ? 'border-r-fg-muted' : 'border-r-line',
                          d.day_off && `bg-subtle ${KEEP_COLOR}`,
                          marked && `bg-changed-bg ${KEEP_COLOR}`,
                        )}
                      >
                        {marked && (
                          <span
                            aria-hidden
                            className={cn(
                              'absolute inset-y-0 left-0 w-[0.4mm] bg-changed',
                              KEEP_COLOR,
                            )}
                          />
                        )}
                        {cell && <OverviewText cell={cell} index={index} />}
                      </td>
                    )
                  }),
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

function OverviewText({ cell, index }: { cell: PlacedCell; index: BoardIndex }) {
  const text = cell.status === 'event' ? '행사' : index.subjectName(cell.subject_id)
  return (
    <span
      className={cn(
        'line-clamp-2 leading-[1.2] break-all',
        // 세 글자부터는 칸 너비(7.5mm)에 맞춰 줄인다
        text.length > 2 ? 'text-[6.5pt] tracking-[-0.06em]' : 'text-[8.5pt]',
        !hasLesson(cell) && 'text-fg-secondary',
        cell.status === 'cancelled' && 'line-through',
      )}
    >
      {text}
    </span>
  )
}
