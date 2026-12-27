import type { CellChange } from './cell-changes'
import { parseWeek } from './weekly-date'

const KEY = 'timecode.seen-changes.v1'

/** 우리 반 시간표에서 바뀐 수업을 마지막으로 확인한 시각. 이 기기에만 저장한다 */
export type SeenChanges = {
  classCode: string
  /** 이 반을 처음 고른 시각. 그 전에 바뀐 것은 알리지 않는다 */
  since: string
  /** 주(월요일)마다 확인한 시각. 다음 주 변경은 다음 주를 열어 봐야 확인한 것이 된다 */
  weeks: Record<string, string>
}

const isTime = (value: unknown): value is string =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value))

export function loadSeen(classCode: string): SeenChanges {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<SeenChanges> | null
    if (stored?.classCode === classCode && isTime(stored.since)) {
      const weeks = Object.entries(stored.weeks ?? {}).filter(([, time]) => isTime(time))
      return { classCode, since: stored.since, weeks: Object.fromEntries(weeks) }
    }
  } catch {
    // 저장소를 쓸 수 없으면 지금부터 바뀐 것만 알린다
  }
  return { classCode, since: new Date().toISOString(), weeks: {} }
}

export function saveSeen(seen: SeenChanges) {
  try {
    localStorage.setItem(KEY, JSON.stringify(seen))
  } catch {
    // 저장하지 못해도 화면을 닫기 전까지는 확인한 것으로 남는다
  }
}

export function unreadChanges(cells: CellChange[], seen: SeenChanges) {
  return cells.filter(({ date, updatedAt }) => {
    const seenAt = seen.weeks[parseWeek(date) ?? ''] ?? seen.since
    return Date.parse(updatedAt) > Date.parse(seenAt)
  })
}

/**
 * 그 주를 확인했다고 적는다. 지난 주의 기록은 지운다.
 * 기기 시계는 서버와 다를 수 있어서, 화면에 나온 변경 가운데 가장 늦은 시각을 적는다.
 */
export function markWeekSeen(
  seen: SeenChanges,
  week: string,
  shown: CellChange[],
  currentWeek: string,
): SeenChanges {
  const weeks = Object.entries(seen.weeks).filter(([key]) => key >= currentWeek)
  const seenAt = new Date(
    Math.max(...shown.map(({ updatedAt }) => Date.parse(updatedAt))),
  ).toISOString()
  return { ...seen, weeks: { ...Object.fromEntries(weeks), [week]: seenAt } }
}
