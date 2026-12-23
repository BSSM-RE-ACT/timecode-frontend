import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError, send, toApiError } from '../http'
import type { Violation } from './workbook'

/**
 * 엑셀 업로드 API (백엔드 TCB-10). dry-run은 위반 목록만 주고, 통과하면 ETag에 미리보기 버전을 담는다.
 * commit은 같은 파일을 If-Match와 함께 다시 보내고, 그사이 데이터가 바뀌었으면 409.
 */
export type UploadInput = { file: File; termCode: string | null }
export type Committed = { batch_id: number; row_counts: Record<string, number> }

/** 저장 단계에서 서버가 돌려준 위반 목록 (422 검증 실패, 409 미리보기 만료) */
export class ViolationError extends ApiError {
  violations: Violation[]
  constructor(status: number, violations: Violation[]) {
    super(status, violations[0]?.message ?? '저장하지 못했어요.')
    this.violations = violations
  }
}

function post(path: string, { file, termCode }: UploadInput, headers?: HeadersInit) {
  const body = new FormData()
  body.append('file', file)
  const query = termCode ? `?${new URLSearchParams({ term_code: termCode })}` : ''
  return send(`/admin/import/${path}${query}`, { method: 'POST', body, headers })
}

export function useDryRun() {
  return useMutation({
    mutationFn: async (input: UploadInput) => {
      const res = await post('dry-run', input)
      if (!res.ok) throw await toApiError(res)
      const { violations } = (await res.json()) as { violations: Violation[] }
      return { violations, revision: res.headers.get('ETag') }
    },
  })
}

export function useCommit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ revision, ...input }: UploadInput & { revision: string }) => {
      const res = await post('commit', input, { 'If-Match': revision })
      if (res.ok) return (await res.json()) as Committed
      const body = (await res
        .clone()
        .json()
        .catch(() => null)) as { violations?: Violation[] } | null
      if (body?.violations) throw new ViolationError(res.status, body.violations)
      throw await toApiError(res)
    },
    onSuccess: () => qc.invalidateQueries(),
  })
}
