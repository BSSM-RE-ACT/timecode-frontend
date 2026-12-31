import type { BaseSlotRead, CellRef, IssueRead, RoomsSaved, RoomsWrite } from '@timecode/api'
import { addDays, dayName, weekday } from './dates'
import { ApiError, request } from './http'

/** 기본 시간표의 교실만 매주 바꾸기 */
export const saveRooms = (body: RoomsWrite) =>
  request<RoomsSaved>('POST', '/api/base-slots/rooms', body)

/** 매주 같은 충돌이 되풀이되므로 요일·교시마다 한 번만, 앞의 3건을 보여 준다 */
export function clashText(conflicts: IssueRead[]): string {
  const lines = [
    ...new Set(
      conflicts.map((c) =>
        c.period_number
          ? `${dayName(c.date)}요일 ${c.period_number}교시 ${c.message}`
          : `${dayName(c.date)}요일 ${c.message}`,
      ),
    ),
  ]
  const more = lines.length > 3 ? ` 외 ${lines.length - 3}건` : ''
  return `저장하지 못했어요. ${lines.slice(0, 3).join(', ')}${more}`
}

export function roomsError(e: unknown): string {
  if (!(e instanceof ApiError)) return '서버에 연결할 수 없어요. 잠시 뒤 다시 시도해 주세요.'
  return e.conflicts.length ? clashText(e.conflicts) : e.message
}

/** 이력에 한 묶음으로 남은 것을 한 번에 되돌린다 */
export const revertBatch = (id: number) => request('POST', `/api/admin/import/${id}/revert`)

/** date 이후(오늘 포함) 처음 오는 같은 요일. 지난 시간표는 바꾸지 않는다 */
export function weeklyFrom(date: string, today: string): string {
  let day = date
  while (day < today) day = addDays(day, 7)
  return day
}

/** 그 칸에 매주 있는 기본 수업. 기간이 겹치면 늦게 시작한 것이 이긴다 (백엔드 overlay.py) */
export function slotOn(slots: BaseSlotRead[], at: CellRef): BaseSlotRead | undefined {
  return slots
    .filter(
      (s) =>
        s.weekday === weekday(at.date) &&
        s.period_number === at.period_number &&
        s.group_ids.includes(at.group_id) &&
        s.effective_from <= at.date &&
        (s.effective_to === null || at.date <= s.effective_to),
    )
    .sort((a, b) => b.effective_from.localeCompare(a.effective_from) || b.id - a.id)[0]
}

/** from 에 하는 수업(now)에 이어 나중에 새로 시작하는 같은 수업까지. 빼면 그날부터 옛 교실로 돌아간다 */
export const withLater = (
  slots: BaseSlotRead[],
  now: BaseSlotRead,
  from: string,
): BaseSlotRead[] => [
  now,
  ...slots.filter(
    (s) =>
      s.effective_from > from &&
      s.term_id === now.term_id &&
      s.weekday === now.weekday &&
      s.period_number === now.period_number &&
      s.subject_id === now.subject_id &&
      String(s.group_ids) === String(now.group_ids),
  ),
]

/** 교실을 roomId 로 바꿀 칸. 이미 그 교실인 칸은 뺀다 */
export const toRoom = (slots: BaseSlotRead[], roomId: number | null): RoomsWrite['slots'] =>
  slots
    .filter((s) => s.room_id !== roomId)
    .map((s) => ({ id: s.id, version: s.version, room_id: roomId }))
