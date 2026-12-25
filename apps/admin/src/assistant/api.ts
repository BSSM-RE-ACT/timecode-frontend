import { useMutation, useQuery } from '@tanstack/react-query'
import type { AssistantDrafts, NoticeRead, SheetExport, SheetFit } from '@timecode/api'
import { request, send, toApiError } from '../http'

/** AI 도우미 API (백엔드 TCB-43·45). 초안만 받고, 저장은 기존 변경·업로드 API로 한다. */

export const useDrafts = () =>
  useMutation({
    mutationFn: (text: string) =>
      request<AssistantDrafts>('POST', '/admin/assistant/drafts', { text }),
  })

export const useNotice = (date: string) =>
  useQuery({
    queryKey: ['admin', 'assistant', 'notice', date],
    queryFn: () => request<NoticeRead>('GET', `/admin/assistant/notice?date=${date}`),
    enabled: !!date,
    // 변경을 등록하고 돌아왔을 때 옛 안내문이 보이지 않게
    staleTime: 0,
  })

export const useFitSheet = () =>
  useMutation({
    mutationFn: async (file: File) => {
      const body = new FormData()
      body.append('file', file)
      const res = await send('/admin/assistant/sheet', { method: 'POST', body })
      if (!res.ok) throw await toApiError(res)
      return (await res.json()) as SheetFit
    },
  })

export const useExportSheet = () =>
  useMutation({
    mutationFn: async (data: SheetExport) => {
      const res = await send('/admin/assistant/sheet/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (!res.ok) throw await toApiError(res)
      const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      return new File([await res.blob()], `기본시간표_${data.term_code}.xlsx`, { type })
    },
  })
