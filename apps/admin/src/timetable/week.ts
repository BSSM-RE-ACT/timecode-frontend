import { blockOf, isBlockEnd, periodName, type BoardRead } from '@timecode/api'
import { addDays, dayName, mondayOf, today } from '../schedule/dates'

/** 정규 교시. 교체는 이 안에서만 한다 */
export const PERIODS: readonly number[] = [1, 2, 3, 4, 5, 6, 7]
/** 방과후1·2의 첫 교시. 두 교시는 내용이 같아 한 칸으로 보여 준다 */
export const BLOCK_PERIODS: readonly number[] = [8, 10]

/** 표에 그릴 교시. 방과후 강좌가 있는 주에만 방과후 칸이 붙는다 */
export const columnsOf = (board: BoardRead): readonly number[] =>
  board.days.some((d) => d.cells.some((c) => blockOf(c.period_number)))
    ? [...PERIODS, ...BLOCK_PERIODS]
    : PERIODS
/** 좁은 표의 머리글: 3, 방1 */
export const shortPeriod = (period: number) => {
  const block = blockOf(period)
  return block ? `방${block}` : String(period)
}
/** 방과후 강좌를 뺀 학급들 */
export const classesOf = (board: BoardRead) => board.groups.filter((g) => g.type !== 'afterschool')
/** 방과후는 두 교시에 같은 문제가 하나씩 생겨서 첫 교시 것만 남긴다 */
export const oncePerBlock = <T extends { period_number: number | null }>(issues: T[]) =>
  issues.filter((i) => !isBlockEnd(i.period_number))

/** 주소의 ?week= 값을 그 주 월요일로. 없거나 잘못됐으면 이번 주 */
export function parseWeek(value: string | null) {
  const valid =
    value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  return mondayOf(valid ? value : today())
}

const monthDay = (date: string) => date.slice(5).replace('-', '.')
/** 11.16 – 11.20 */
export const weekLabel = (week: string) => `${monthDay(week)} – ${monthDay(addDays(week, 4))}`
/** 화 3교시, 화 방과후1 */
export const slotLabel = (date: string, period: number) => `${dayName(date)} ${periodName(period)}`
