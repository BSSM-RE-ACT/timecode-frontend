import type { BoardRead } from '@timecode/api'

/** id → 이름. board 응답의 목록으로 만든다 */
export function namesOf(board: BoardRead | undefined) {
  const map = <T extends { id: number }>(list: T[] | undefined, read: (x: T) => string) => {
    const m = new Map(list?.map((x) => [x.id, read(x)]))
    return (id: number | null | undefined) => (id ? (m.get(id) ?? '?') : '')
  }
  return {
    teacher: map(board?.teachers, (t) => t.name),
    group: map(board?.groups, (g) => g.code),
    room: map(board?.rooms, (r) => r.name),
    subject: map(board?.subjects, (s) => s.name),
  }
}
export type Names = ReturnType<typeof namesOf>
