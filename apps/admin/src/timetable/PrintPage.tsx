import { useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { blockOf, periodName, type BoardRead } from '@timecode/api'
import { Button, cn } from '@timecode/ui'
import { TABS } from '../layout/nav'
import { Page } from '../layout/Page'
import { dayName } from '../schedule/dates'
import { useBoard } from '../schedule/queries'
import { indexBoard, slotKey, type BoardIndex } from './board'
import { ClassOverview } from './ClassOverview'
import { Select } from './Select'
import {
  addTargets,
  parseTargets,
  pickClasses,
  printUrl,
  sheetCells,
  sheetPeriods,
  sheetTitle,
  shortName,
  type SheetCell,
  type SheetTarget,
} from './sheet'
import { LoadError, Skeleton } from './States'
import { useWeek } from './useWeek'
import { classesOf, weekLabel } from './week'
import { WeekNav } from './WeekNav'

const OVERVIEW_PAGE = 'size: A4 landscape; margin: 10mm'
const KEEP_COLOR = '[print-color-adjust:exact]'

/** 학급·교사 주간 시간표 A4 인쇄. 여러 반은 한 표에, 나머지는 한 장에 하나씩 (TCF-32, TCF-70) */
export function PrintPage() {
  const [week, setWeek] = useWeek()
  const [params, setParams] = useSearchParams()
  const query = useBoard(week)
  const board = query.data
  const index = useMemo(() => (board ? indexBoard(board) : null), [board])
  const targets = parseTargets(params)

  const nameOf = (t: SheetTarget) =>
    t.kind === 'group'
      ? board?.groups.find((g) => g.id === t.id)?.name
      : board?.teachers.find((x) => x.id === t.id)?.name
  const each = params.get('each') === '1'
  const show = (next: SheetTarget[], nextEach = each) =>
    setParams(`${printUrl(week, next).split('?')[1]!}${nextEach ? '&each=1' : ''}`)
  const add = (added: SheetTarget[]) => show(addTargets(targets, added))
  const classes = board ? classesOf(board) : []
  const grades = [...new Set(classes.flatMap((g) => g.grade ?? []))].sort((a, b) => a - b)
  // 지워진 학급·교사가 주소에 남아 있으면 건너뛴다
  const picked = targets.filter((t) => nameOf(t))
  // 두 반 이상이면 반이 행인 표 하나로 모으고, 한 장씩 뽑는 것은 따로 고른다
  const several = picked.filter((t) => t.kind === 'group').length > 1
  const overview =
    several && !each
      ? classes.filter((g) => picked.some((t) => t.kind === 'group' && t.id === g.id))
      : []
  const sheets = overview.length ? picked.filter((t) => t.kind !== 'group') : picked
  const pages = sheets.length + (overview.length ? 1 : 0)

  // 브라우저가 문서 제목을 PDF 파일 이름으로 쓴다
  const title = pages
    ? sheetTitle([...(overview.length ? ['학반'] : []), ...sheets.map((t) => nameOf(t)!)], week)
    : null
  useEffect(() => {
    if (!title) return
    const before = document.title
    document.title = title
    return () => {
      document.title = before
    }
  }, [title])

  return (
    <>
      <style>
        {`@page { ${overview.length && !sheets.length ? OVERVIEW_PAGE : 'size: A4 portrait; margin: 16mm'} }
@page overview { ${OVERVIEW_PAGE} }`}
      </style>
      <div className="print:hidden">
        <Page
          title="시간표 인쇄"
          description="여러 반을 고르면 한 표로 A4 한 장에 나와요. 인쇄 창의 대상에서 ‘PDF로 저장’을 고르면 파일로 받아요. 바뀐 칸은 노랑으로 표시돼요."
          tabs={TABS.timetable}
          actions={
            <>
              <WeekNav week={week} onChange={setWeek} />
              <Button size="sm" disabled={!pages} onClick={() => window.print()}>
                PDF 저장 · 인쇄{pages > 1 && ` (${pages}장)`}
              </Button>
            </>
          }
        >
          {query.isError ? (
            <LoadError error={query.error} onRetry={() => query.refetch()} />
          ) : !board ? (
            <Skeleton />
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Select
                aria-label="학급 추가"
                value=""
                onChange={(e) => add(pickClasses(classes, e.target.value))}
              >
                <option value="">학급 추가</option>
                <option value="all">전체 학급</option>
                {grades.map((n) => (
                  <option key={n} value={`grade:${n}`}>
                    {n}학년 전체
                  </option>
                ))}
                {classes.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="교사 추가"
                value=""
                onChange={(e) => add([{ kind: 'teacher', id: Number(e.target.value) }])}
              >
                <option value="">교사 추가</option>
                {board.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
              {several && (
                <Select
                  aria-label="학급 인쇄 모양"
                  value={each ? 'each' : 'overview'}
                  onChange={(e) => show(targets, e.target.value === 'each')}
                >
                  <option value="overview">한 표로 모아서</option>
                  <option value="each">반마다 한 장씩</option>
                </Select>
              )}
              {picked.map((t) => (
                <button
                  key={`${t.kind}${t.id}`}
                  type="button"
                  aria-label={`${nameOf(t)} 빼기`}
                  onClick={() => show(targets.filter((x) => x !== t))}
                  className="h-8 rounded-md bg-subtle px-2.5 text-[13px] text-fg hover:bg-line"
                >
                  {nameOf(t)} <span className="text-fg-muted">×</span>
                </button>
              ))}
              {picked.length > 1 && (
                <button
                  type="button"
                  onClick={() => show([])}
                  className="h-8 px-2 text-[13px] text-fg-secondary hover:underline"
                >
                  모두 빼기
                </button>
              )}
              {picked.length === 0 && (
                <p className="text-sm text-fg-muted">인쇄할 학급이나 교사를 골라 주세요.</p>
              )}
            </div>
          )}
        </Page>
      </div>

      {board && index && (
        <div className="mt-8 flex flex-col gap-10 print:mt-0 print:block">
          {overview.length > 0 && (
            <div className="contents max-lg:block max-lg:overflow-x-auto print:contents">
              <ClassOverview board={board} index={index} classes={overview} week={week} />
            </div>
          )}
          {sheets.map((t) => (
            <Sheet
              key={`${t.kind}${t.id}`}
              name={`${nameOf(t)}${t.kind === 'teacher' ? ' 선생님' : ''}`}
              board={board}
              index={index}
              target={t}
              week={week}
            />
          ))}
        </div>
      )}
    </>
  )
}

type SheetProps = {
  name: string
  board: BoardRead
  index: BoardIndex
  target: SheetTarget
  week: string
}

function Sheet({ name, board, index, target, week }: SheetProps) {
  const cells = sheetCells(board, target)
  const periods = sheetPeriods(cells)
  return (
    <section className="w-full max-w-[178mm] break-after-page last:break-after-auto">
      <header className="mb-[6mm] flex items-baseline justify-between">
        <h2 className="text-[14pt] font-bold text-fg">{name} 주간 시간표</h2>
        <p className="font-mono text-[9.5pt] text-fg-secondary">
          {week.slice(0, 4)}. {weekLabel(week)}
        </p>
      </header>
      <table className="w-full table-fixed border-collapse border border-line-strong text-fg print:w-[calc(100%-1px)]">
        <colgroup>
          <col className="w-[13mm]" />
        </colgroup>
        <thead>
          <tr>
            <th
              className={cn(
                'h-[10mm] border border-line bg-subtle text-[8pt] font-medium',
                KEEP_COLOR,
              )}
            >
              교시
            </th>
            {board.days.map((d) => (
              <th
                key={d.date}
                scope="col"
                className={cn('border border-line bg-subtle text-[9.5pt] font-medium', KEEP_COLOR)}
              >
                {dayName(d.date)} {Number(d.date.slice(8))}
                {d.day_off && ' (휴일)'}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {periods.map((n) => (
            <tr key={n}>
              <th
                scope="row"
                className={cn(
                  `border border-line bg-subtle ${KEEP_COLOR}`,
                  // 방과후 줄이 붙어도 A4 세로 한 장에 들어가야 한다
                  periods.length > 7 ? 'h-[26mm]' : 'h-[33mm]',
                  blockOf(n) ? 'text-[8pt] font-medium' : 'font-mono text-[9.5pt]',
                )}
              >
                {blockOf(n) ? periodName(n) : n}
              </th>
              {board.days.map((d) => {
                const list = cells.get(slotKey(d.date, n)) ?? []
                const changed = list.some((x) => x.lost || x.cell.status !== 'normal')
                return (
                  <td
                    key={d.date}
                    className={cn(
                      'relative overflow-hidden border border-line px-[2mm] text-center align-middle',
                      changed && `bg-changed-bg ${KEEP_COLOR}`,
                    )}
                  >
                    {changed && (
                      <span className="absolute top-[1.5mm] right-[2mm] text-[6.5pt] text-changed-fg">
                        변경
                      </span>
                    )}
                    {list.map((x) => (
                      <SheetLesson key={x.cell.group_id} {...x} kind={target.kind} index={index} />
                    ))}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function SheetLesson({
  cell,
  lost,
  kind,
  index,
}: SheetCell & { kind: SheetTarget['kind']; index: BoardIndex }) {
  const { base } = cell
  const subject = (id: number | null) => shortName(index.subjectName(id))
  const teachers = (ids: number[]) => ids.map((id) => shortName(index.teacherName(id))).join(', ')
  // 교실만 바뀌었으면 원래 교실을, 아니면 원래 수업을 적는다
  const onlyRoom =
    base &&
    base.subject_id === cell.subject_id &&
    base.teacher_ids.join() === cell.teacher_ids.join() &&
    base.room_id !== cell.room_id
  const original = !base
    ? null
    : kind === 'teacher'
      ? `${blockOf(cell.period_number) ? '' : `${index.groupCode(cell.group_id)} `}${subject(base.subject_id)}`
      : onlyRoom
        ? index.roomName(base.room_id)
        : [subject(base.subject_id), teachers(base.teacher_ids)].filter(Boolean).join(' ')

  if (cell.status === 'event') return <p className="text-[14pt] font-bold">{cell.memo ?? '행사'}</p>
  if (lost || cell.status === 'cancelled')
    return (
      <>
        <p className="text-[14pt] leading-tight font-bold">
          {lost && cell.status !== 'cancelled' ? '수업 없음' : '휴강'}
        </p>
        {original && (
          <p className="mt-[2mm] text-[9.5pt] text-fg-secondary line-through">{original}</p>
        )}
      </>
    )
  const who =
    kind === 'group'
      ? teachers(cell.teacher_ids)
      : !blockOf(cell.period_number) && index.groupCode(cell.group_id)
  // 자기 교실(1-2 → 1-2교실)은 칸마다 되풀이되니 빼고, 교실이 바뀐 칸에는 늘 적는다
  const room = index.roomName(cell.room_id)
  const showRoom = room && (onlyRoom || room !== `${index.groupCode(cell.group_id)}교실`)
  return (
    <>
      <p className="text-[20pt] leading-none font-bold">{subject(cell.subject_id)}</p>
      {who && <p className="mt-[2.5mm] text-[12.5pt] leading-none font-medium">{who}</p>}
      {showRoom && <p className="mt-[2mm] text-[8pt] leading-none text-fg-secondary">{room}</p>}
      {kind === 'group' && cell.status === 'changed' && original && (
        <p className="mt-[1.5mm] truncate text-[8pt] leading-tight text-fg-secondary">
          원래 {original}
        </p>
      )}
    </>
  )
}
