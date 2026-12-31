import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request } from '../http'
import type { PeriodTime } from './validate'

/**
 * 기준 데이터 API (명세 6장 `/admin/{자원}`, 백엔드 app/schemas/master.py). 수정은 조회한 version을 그대로 보내고, 다르면 409.
 */
type Versioned = { version: number }
export type Term = Versioned & { id: number; code: string; start_date: string; end_date: string }
export type Teacher = Versioned & {
  id: number
  name: string
  roster_id: number | null
  subjects: string[] | null
}
export type Room = Versioned & { id: number; name: string; is_special: boolean }
export type Subject = Versioned & { id: number; name: string }
export type Group = Versioned & {
  id: number
  code: string
  type: 'class' | 'major' | 'elective'
  grade: number
  name: string
  home_room_id: number | null
  /** 담임 */
  homeroom_teacher_id: number | null
}
export type PeriodSet = Versioned & {
  id: number
  term_id: number
  name: string
  periods: PeriodTime[]
}
/** 휴일·교시표 변경은 날짜가 키다 */
export type Holiday = Versioned & { date: string; name: string }
export type DaySchedule = Versioned & { date: string; period_set_id: number }

export type Resources = {
  terms: Term
  teachers: Teacher
  rooms: Room
  subjects: Subject
  groups: Group
  'period-sets': PeriodSet
  holidays: Holiday
  'day-schedules': DaySchedule
}
export type ResourceName = keyof Resources

export function useList<K extends ResourceName>(resource: K) {
  return useQuery({
    queryKey: ['admin', resource],
    queryFn: () => request<Resources[K][]>('GET', `/admin/${resource}`),
  })
}

/** 먼저 저장한 것을 되돌린다 */
export type Rollback = (() => Promise<unknown>) | undefined

export type SaveInput = {
  key?: string | number
  body: Record<string, unknown>
  /** 먼저 저장할 것. 실패하면 본문도 저장하지 않고, 본문이 실패하면 이것도 되돌린다 */
  before?: () => Promise<Rollback>
}

/** key가 있으면 수정(PATCH), 없으면 추가(POST) */
export function useSave(resource: ResourceName) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async ({ key, body, before }: SaveInput) => {
      const rollback = await before?.()
      try {
        return await (key === undefined
          ? request('POST', `/admin/${resource}`, body)
          : request('PATCH', `/admin/${resource}/${key}`, body))
      } catch (e) {
        // 되돌리지 못해도 처음 실패한 까닭을 보여 준다
        await rollback?.().catch(() => {})
        throw e
      }
    },
    // 실패(409)해도 다른 사람이 고친 값을 다시 받아 온다
    onSettled: refresh,
  })
}

export function useRemove(resource: ResourceName) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (key: string | number) => request('DELETE', `/admin/${resource}/${key}`),
    onSettled: refresh,
  })
}

/** 이름을 바꾸면 시간표·통계에도 보이므로 전부 새로 받는다 */
function useRefresh() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries()
  }
}
