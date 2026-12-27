import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import type {
  CellRef,
  ChangeBatchRead,
  ChangeCreate,
  ChangeValidation,
  FreeRoomsRead,
  HoursRead,
  SwapBatch,
  SwapCandidates,
} from '@timecode/api'
import { addDays } from '../schedule/dates'
import { ApiError, query, request } from '../schedule/http'

/** 충돌이면 무엇이 겹치는지까지 보여 준다 */
export function errorText(e: unknown) {
  if (!(e instanceof ApiError)) return '서버에 연결할 수 없어요. 잠시 뒤 다시 시도해 주세요.'
  return e.conflicts.length ? e.conflicts.map((c) => c.message).join(', ') : e.message
}

export function useFreeRooms(date: string) {
  return useQuery({
    queryKey: ['admin', 'free-rooms', date],
    queryFn: () => request<FreeRoomsRead>('GET', `/api/free/rooms?date=${date}`),
    placeholderData: keepPreviousData,
  })
}

/** 월~금 하루씩. 요일별 총시수가 필요해서 나눠 받고, 주간 합계는 더해서 쓴다. */
export function useWeekHours(week: string) {
  return useQueries({
    queries: [0, 1, 2, 3, 4].map((i) => {
      const day = addDays(week, i)
      return {
        queryKey: ['admin', 'hours', day],
        queryFn: () =>
          request<HoursRead>('GET', `/api/stats/hours?date_from=${day}&date_to=${day}`),
      }
    }),
  })
}

/** 바꿀 수 있는 칸과 2단계 연쇄 교체를 서버가 찾아 준다 */
/** week 는 찾을 주의 월요일. 비우면 고른 수업의 주 */
export const candidatesQuery = (source: CellRef | null, week?: string) => ({
  queryKey: ['admin', 'swap-candidates', source, week],
  queryFn: () =>
    request<SwapCandidates>(
      'GET',
      `/api/changes/swap-candidates${query({
        date: source!.date,
        period_number: source!.period_number,
        group_id: source!.group_id,
        week,
      })}`,
    ),
  enabled: source !== null,
  staleTime: 0,
  gcTime: 0,
})
export const useCandidates = (source: CellRef | null) => useQuery(candidatesQuery(source))

/** 저장하지 않고 서버 규칙으로 충돌·경고만 확인한다 */
export function useValidation(changes: ChangeCreate[] | null) {
  return useQuery({
    queryKey: ['admin', 'swap-validate', changes],
    queryFn: () => request<ChangeValidation>('POST', '/api/changes/validate', { changes }),
    enabled: changes !== null,
    staleTime: 0,
    gcTime: 0,
  })
}

/** 저장 실패 이유는 스낵바가 아니라 미리보기 옆에 계속 보여 주려고 useScheduleMutation을 쓰지 않는다 */
export function useSwap(
  onSuccess: (result: ChangeBatchRead) => void,
  onError?: (error: Error) => void,
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: SwapBatch) =>
      request<ChangeBatchRead>('POST', '/api/changes/swap-batch', body),
    onSuccess,
    onError,
    // 409면 다른 사람이 먼저 바꿨을 수 있어 실패해도 다시 불러온다
    onSettled: () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'me' }),
  })
}
