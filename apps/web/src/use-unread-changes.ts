import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchCellChanges } from './cell-changes'
import { loadSeen, markWeekSeen, saveSeen, unreadChanges } from './seen-changes'
import type { StudentPreferences } from './student-preferences'
import { retryWeeklyRequest } from './timetable-targets'
import { useClassGroup } from './use-timetable'
import { addDays, currentWeekStart, parseWeek } from './weekly-date'

export type UnreadChanges = {
  hasUnread: boolean
  /** 점을 찍을 칸. 확인한 뒤에도 화면을 닫을 때까지는 남겨 둔다 */
  cells: ReadonlySet<string>
  markSeen: (week: string) => void
}

/** 우리 반에서 마지막으로 본 뒤 바뀐 수업 (이번 주·다음 주) */
export function useUnreadChanges({ selectedClass, showChanged }: StudentPreferences) {
  const qc = useQueryClient()
  const classCode = selectedClass ? `${selectedClass.grade}-${selectedClass.classNumber}` : ''
  const { group } = useClassGroup(selectedClass)
  const groupId = group?.id ?? null
  const currentWeek = currentWeekStart()

  const [seen, setSeen] = useState(() => loadSeen(classCode))
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set())
  if (seen.classCode !== classCode) {
    setSeen(loadSeen(classCode))
    setMarked(new Set())
  }
  useEffect(() => {
    if (seen.classCode) saveSeen(seen)
  }, [seen])

  const { data } = useQuery({
    retry: retryWeeklyRequest,
    queryKey: ['unread-changes', groupId, currentWeek, seen.since],
    queryFn: async ({ signal }) => {
      const range = { from: currentWeek, to: addDays(currentWeek, 13), since: seen.since }
      const cells = await fetchCellChanges(
        { target: 'groups', targetId: groupId!, ...range },
        signal,
      )
      // 점만 찍히고 시간표는 옛것인 채로 "확인함"이 되지 않게 시간표도 다시 받는다
      if (unreadChanges(cells, seen).length > 0)
        await qc.invalidateQueries({ queryKey: ['weekly-timetable', 'groups', groupId] })
      return cells
    },
    enabled: showChanged && groupId !== null,
    refetchInterval: 5 * 60_000,
  })

  const unread = data && showChanged ? unreadChanges(data, seen) : []

  function markSeen(week: string) {
    const shown = unread.filter(({ date }) => parseWeek(date) === week)
    if (shown.length === 0) return
    setMarked((previous) => new Set([...previous, ...shown.map(({ key }) => key)]))
    setSeen((previous) => markWeekSeen(previous, week, shown, currentWeek))
  }

  const cells = new Set(showChanged ? [...marked, ...unread.map(({ key }) => key)] : [])
  return { hasUnread: unread.length > 0, cells, markSeen } satisfies UnreadChanges
}
