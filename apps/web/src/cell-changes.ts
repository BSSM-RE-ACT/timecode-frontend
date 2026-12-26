import { useQuery } from '@tanstack/react-query'
import type { ChangeRead } from '@timecode/api'
import type { Block } from './timetable-grid'
import { retryWeeklyRequest, WeeklyRequestError, type TimetableTarget } from './timetable-targets'

/** 바뀐 칸 하나의 등록 정보. 무엇이 바뀌었는지는 시간표 응답(GridLesson.change)에 있다 */
export type CellChange = {
  date: string
  key: string
  /** 교사 이름이 들어갈 수 있어 로그인했을 때만 온다. 기기에 저장하지 않는다 */
  memo: string | null
  updatedAt: string
}

type CellDiff = {
  date: string
  period_number: number
  group_id: number
  change_ids: number[]
  memo: string | null
}

export const cellKey = (date: string, period: number, groupId: number) =>
  `${date}:${period}:${groupId}`

/** 칸마다 걸린 변경을 붙인다. changes에 없는(since보다 오래된) 변경만 있는 칸은 뺀다 */
export function joinChanges(
  diffs: CellDiff[],
  changes: Pick<ChangeRead, 'id' | 'updated_at'>[],
): CellChange[] {
  const updated = new Map(changes.map(({ id, updated_at }) => [id, updated_at]))
  return diffs.flatMap(({ date, period_number, group_id, change_ids, memo }) => {
    const updatedAt = change_ids
      .flatMap((id) => updated.get(id) ?? [])
      .sort((a, b) => Date.parse(a) - Date.parse(b))
      .at(-1)
    return updatedAt ? [{ date, key: cellKey(date, period_number, group_id), memo, updatedAt }] : []
  })
}

/** 한 칸으로 묶인 수업 중 하나라도 keys에 들어 있는지 */
export const hasCell = (block: Block, date: string, keys?: ReadonlySet<string>) =>
  !!keys?.size && blockKeys(block, date).some((key) => keys.has(key))

export function blockKeys({ start, end, lessons }: Block, date: string) {
  return Array.from({ length: end - start + 1 }, (_, index) =>
    lessons.map(({ groupId }) => cellKey(date, start + index, groupId)),
  ).flat()
}

type Range = { target: TimetableTarget; targetId: number; from: string; to: string; since?: string }

export async function fetchCellChanges(
  { target, targetId, from, to, since }: Range,
  signal: AbortSignal,
) {
  const range = { date_from: from, date_to: to }
  async function get(path: string, params: Record<string, string>) {
    const response = await fetch(`${path}?${new URLSearchParams(params)}`, { signal })
    if (!response.ok) throw new WeeklyRequestError(response.status)
    const data: unknown = await response.json()
    if (!Array.isArray(data)) throw new Error('변경 목록의 형식이 올바르지 않아요.')
    return data
  }
  // 교실로는 거를 수 없으므로 전부 받고, 칸을 찾을 때 반으로 맞춘다
  const filter: Record<string, string> =
    target === 'groups'
      ? { group_id: String(targetId) }
      : target === 'teachers'
        ? { teacher_id: String(targetId) }
        : {}
  const [diffs, changes] = await Promise.all([
    get('/api/timetable/compare', { ...range, ...filter }),
    get('/api/changes', { ...range, ...(since && { since }) }),
  ])
  return joinChanges(diffs as CellDiff[], changes as ChangeRead[])
}

export function useCellChanges(
  target: TimetableTarget,
  targetId: number | null,
  from: string,
  to: string,
  enabled: boolean,
) {
  return useQuery({
    retry: retryWeeklyRequest,
    queryKey: ['cell-changes', target, targetId, from, to],
    queryFn: ({ signal }) => fetchCellChanges({ target, targetId: targetId!, from, to }, signal),
    enabled: enabled && targetId !== null,
  })
}
