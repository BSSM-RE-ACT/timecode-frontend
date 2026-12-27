import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  BoardRead,
  DayScheduleRead,
  HolidayRead,
  LockRead,
  PeriodSetRead,
} from '@timecode/api'
import { mondayOf } from './dates'
import { request } from './http'
import { showSnackbar } from './snackbarStore'

/** 한 주(월~금) 전체 시간표와 교사·학급·교실·과목 이름. week 는 그 주의 아무 날짜 */
export const boardQuery = (date: string) => {
  const week = mondayOf(date)
  return {
    queryKey: ['admin', 'board', week],
    queryFn: () => request<BoardRead>('GET', `/api/timetable/board?week=${week}`),
    enabled: !!date,
  }
}
export const useBoard = (date: string) => useQuery(boardQuery(date))

type PeriodItem = { number: number; start_time: string; end_time: string }
/** 그날의 교시 시각. 단축 수업인 날은 그날 교시표를 따른다 */
export const usePeriods = (date: string, enabled: boolean) =>
  useQuery({
    queryKey: ['admin', 'periods', date],
    queryFn: () => request<PeriodItem[]>('GET', `/api/periods?date=${date}`),
    enabled,
  })

const list = <T>(name: string) => ({
  queryKey: ['admin', name],
  queryFn: () => request<T[]>('GET', `/api/admin/${name}`),
})
export const useLocks = () => useQuery(list<LockRead>('locks'))
export const useHolidays = () => useQuery(list<HolidayRead>('holidays'))
export const useDaySchedules = () => useQuery(list<DayScheduleRead>('day-schedules'))
export const usePeriodSets = () => useQuery(list<PeriodSetRead>('period-sets'))

/** 시간표를 바꾸는 요청. 끝나면 화면 데이터를 새로 읽고, 실패하면 스낵바로 알린다. */
export function useScheduleMutation<V, R = unknown>(
  run: (input: V) => Promise<R>,
  onSuccess?: (result: R, input: V) => void,
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: run,
    onSuccess,
    onError: (e) => showSnackbar(e instanceof Error ? e.message : '요청을 처리하지 못했어요.'),
    // 다른 사람이 먼저 고쳐 409 가 난 경우도 새로 읽어야 하므로 실패해도 갱신한다
    onSettled: () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'me' }),
  })
}
