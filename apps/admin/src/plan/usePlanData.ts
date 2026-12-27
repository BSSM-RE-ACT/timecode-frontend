import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { BaseSlotRead, PlanSaved, PlanWrite } from '@timecode/api'
import { useMemo } from 'react'
import { useList, type Group, type Room, type Subject, type Teacher } from '../master/api'
import { request } from '../schedule/http'

/** 번호를 이름으로 바꾸는 데 필요한 기준 데이터 */
export type PlanData = {
  groups: Group[]
  teachers: Teacher[]
  rooms: Room[]
  subjects: Subject[]
  homeRooms: Map<number, number | null>
  group: (id: number) => string
  teacher: (id: number) => string
  room: (id: number) => string
  subject: (id: number) => string
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'ko')

export function usePlanData() {
  const terms = useList('terms')
  const groups = useList('groups')
  const teachers = useList('teachers')
  const rooms = useList('rooms')
  const subjects = useList('subjects')
  const data = useMemo<PlanData | null>(() => {
    if (!groups.data || !teachers.data || !rooms.data || !subjects.data) return null
    const lookup = <T extends { id: number }>(rows: T[], text: (row: T) => string) => {
      const names = new Map(rows.map((r) => [r.id, text(r)]))
      return (id: number) => names.get(id) ?? '?'
    }
    const classes = groups.data.filter((g) => g.type === 'class')
    return {
      groups: classes.sort((a, b) => a.code.localeCompare(b.code, 'ko', { numeric: true })),
      teachers: [...teachers.data].sort(byName),
      rooms: [...rooms.data].sort(byName),
      subjects: [...subjects.data].sort(byName),
      homeRooms: new Map(classes.map((g) => [g.id, g.home_room_id])),
      group: lookup(groups.data, (g) => g.code),
      teacher: lookup(teachers.data, (t) => t.name),
      room: lookup(rooms.data, (r) => r.name),
      subject: lookup(subjects.data, (s) => s.name),
    }
  }, [groups.data, teachers.data, rooms.data, subjects.data])
  return { terms, data, queries: [terms, groups, teachers, rooms, subjects] }
}

export const fetchBaseSlots = (termId: number) =>
  request<BaseSlotRead[]>('GET', `/api/base-slots?term_id=${termId}`)

export function useSavePlan(onSuccess: (saved: PlanSaved) => void) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: PlanWrite) => request<PlanSaved>('POST', '/api/base-slots/plan', body),
    onSuccess,
    onSettled: () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'me' }),
  })
}
