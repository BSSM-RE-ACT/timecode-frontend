import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import type { FeedbackKind, FeedbackRead } from '@timecode/api'
import { request } from '../http'

export type FeedbackFilter = { kind: FeedbackKind | ''; done: 'true' | 'false' | '' }

const KEY = ['admin', 'feedback']
const PAGE = 50

export const useFeedback = (filter: FeedbackFilter) =>
  useInfiniteQuery({
    queryKey: [...KEY, filter],
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ limit: String(PAGE) })
      if (filter.kind) params.set('kind', filter.kind)
      if (filter.done) params.set('done', filter.done)
      if (pageParam !== undefined) params.set('before_id', String(pageParam))
      return request<FeedbackRead[]>('GET', `/admin/feedback?${params}`)
    },
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => (last.length === PAGE ? last.at(-1)!.id : undefined),
  })

/** 저장이 끝나면(실패해도) 목록을 다시 불러온다 */
export function useSetDone() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, version, done }: FeedbackRead) =>
      request<FeedbackRead>('PATCH', `/admin/feedback/${id}`, { done: !done, version }),
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

export function useDeleteFeedback() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, version }: FeedbackRead) =>
      request<void>('DELETE', `/admin/feedback/${id}?version=${version}`),
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}
