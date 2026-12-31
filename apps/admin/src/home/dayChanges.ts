import { isBlockEnd, periodName, type BoardDay, type BoardRead } from '@timecode/api'
import { periodLabel } from '../schedule/dates'
import type { BoardIndex } from '../timetable/board'
import { classesOf } from '../timetable/week'

export type DayChange = { key: string; who: string; when: string; now: string; before?: string }

/** 그날 기본 시간표와 다른 수업. 행사는 여러 반·교시를 한 줄로 묶는다 */
export function dayChanges(board: BoardRead, ix: BoardIndex, day: BoardDay): DayChange[] {
  const classes = classesOf(board).map((g) => g.id)
  const rows: (DayChange & { order: number })[] = []
  /** 행사 이름 → 반 → 교시 */
  const events = new Map<string, Map<number, number[]>>()

  for (const c of day.cells) {
    if (c.status === 'normal' || isBlockEnd(c.period_number)) continue
    if (c.status === 'event' && classes.includes(c.group_id)) {
      const name = c.memo || '행사'
      const groups = events.get(name) ?? new Map<number, number[]>()
      groups.set(c.group_id, [...(groups.get(c.group_id) ?? []), c.period_number])
      events.set(name, groups)
      continue
    }
    const now = ix.lessonText(c)
    const before = ix.lessonText(c.base)
    const roomOnly = c.status === 'changed' && now === before
    rows.push({
      key: `${c.group_id}-${c.period_number}`,
      order: c.period_number,
      who: ix.groupCode(c.group_id),
      when: periodName(c.period_number),
      now: c.status === 'cancelled' ? '수업 없음' : c.status === 'event' ? c.memo || '행사' : now,
      before: roomOnly
        ? `교실 ${ix.roomName(c.base?.room_id ?? null) || '없음'} → ${ix.roomName(c.room_id) || '없음'}`
        : `원래 ${before}`,
    })
  }

  for (const [name, groups] of events) {
    // 같은 교시에 하는 반끼리 묶는다
    const same = new Map<string, { ids: number[]; first: number }>()
    for (const [id, periods] of groups) {
      const when = periodLabel(periods)
      const entry = same.get(when)
      if (entry) entry.ids.push(id)
      else same.set(when, { ids: [id], first: Math.min(...periods) })
    }
    for (const [when, { ids, first }] of same)
      rows.push({
        key: `${name}-${when}`,
        order: first,
        who:
          ids.length === classes.length
            ? '전체 학급'
            : ids.length > 1
              ? `${ix.groupCode(ids[0]!)} 외 ${ids.length - 1}반`
              : ix.groupCode(ids[0]!),
        when,
        now: name,
      })
  }
  return rows
    .sort((a, b) => a.order - b.order)
    .map(({ key, who, when, now, before }) => ({ key, who, when, now, before }))
}
