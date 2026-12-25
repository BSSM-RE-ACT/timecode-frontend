import type { IssueRead } from '@timecode/api'
import { notReadyText, sessionFetch } from '../session'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly conflicts: IssueRead[] = [],
  ) {
    super(message)
  }
}

/** JSON API 호출. 실패하면 백엔드의 detail(과 충돌 목록)을 담은 ApiError 를 던진다. */
export async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await sessionFetch(url, {
    method,
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  })
  if (!res.ok) {
    const error = await res.json().catch(() => null)
    // FastAPI 입력 검증 오류(422)의 detail 은 문자열이 아니라 목록이다
    const detail = typeof error?.detail === 'string' ? error.detail : '요청을 처리하지 못했어요.'
    const message = notReadyText(res.status, detail) ?? detail
    throw new ApiError(res.status, message, error?.conflicts ?? [])
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

/** 값이 있는 것만 붙인 쿼리 문자열 */
export function query(params: Record<string, string | number | null | undefined>) {
  const entries = Object.entries(params).filter(
    ([, v]) => v !== null && v !== undefined && v !== '',
  )
  return entries.length
    ? `?${new URLSearchParams(entries.map(([k, v]) => [k, String(v)] as [string, string]))}`
    : ''
}
