import type { BoardCell, LockCreate, LockRead } from '@timecode/api'
import { weekday } from './dates'
import { request } from './http'
import { useLocks, useScheduleMutation } from './queries'
import { showSnackbar } from './snackbarStore'

/** 이 칸을 잠그고 있는 고정들. 백엔드 conflict.py 의 _lock_matches 와 같은 규칙 */
export function locksOn(locks: LockRead[], date: string, cell: BoardCell) {
  const lessons = [cell, cell.base].filter((x) => x !== null)
  return locks.filter(
    (l) =>
      l.period_number === cell.period_number &&
      (l.date === null || l.date === date) &&
      (l.weekday === null || l.weekday === weekday(date)) &&
      (l.group_id === null || l.group_id === cell.group_id) &&
      (l.teacher_id === null || lessons.some((x) => x.teacher_ids.includes(l.teacher_id!))) &&
      (l.room_id === null || lessons.some((x) => x.room_id === l.room_id)),
  )
}

/**
 * 칸 고정 토글. 고정하면 교체·변경을 막는다.
 * weekly 면 매주 그 요일, 아니면 그날만 고정한다. 풀 때는 걸려 있는 고정을 모두 지운다.
 */
export function useLockToggle() {
  const locks = useLocks()
  const toggle = useScheduleMutation(
    async ({ date, cell, weekly }: { date: string; cell: BoardCell; weekly?: boolean }) => {
      const target = `${cell.period_number}교시`
      if (!cell.locked) {
        const lock: LockCreate = {
          ...(weekly ? { weekday: weekday(date) } : { date }),
          period_number: cell.period_number,
          group_id: cell.group_id,
        }
        await request('POST', '/api/admin/locks', lock)
        return `${target}를 고정했어요`
      }
      for (const lock of locksOn(locks.data ?? [], date, cell))
        await request('DELETE', `/api/admin/locks/${lock.id}`)
      return `${target} 고정을 풀었어요`
    },
    (message) => showSnackbar(message),
  )
  return { toggle, ready: locks.isSuccess }
}
