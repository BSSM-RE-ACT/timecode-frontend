import { notReadyText, sessionFetch } from './session'

/** 관리자 API 호출. 실패하면 화면에 그대로 보여 줄 문구를 담은 ApiError를 던진다. */
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await send(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) throw await toApiError(res)
  return (res.status === 204 ? undefined : await res.json()) as T
}

export async function send(path: string, init?: RequestInit): Promise<Response> {
  try {
    return await sessionFetch(`/api${path}`, init)
  } catch {
    throw new ApiError(0, '서버에 연결할 수 없어요. 잠시 뒤 다시 시도해 주세요.')
  }
}

export async function toApiError(res: Response): Promise<ApiError> {
  if (res.status === 401) return new ApiError(401, '로그인이 끝났어요. 다시 로그인해 주세요.')
  if (res.status === 403) return new ApiError(403, '관리자 권한이 필요해요.')
  const body = (await res.json().catch(() => null)) as { detail?: unknown } | null
  // FastAPI 입력 검증(422)은 detail이 배열이라 사람이 읽을 문구가 아니다
  const detail = typeof body?.detail === 'string' ? body.detail : null
  return new ApiError(
    res.status,
    notReadyText(res.status, detail) ?? detail ?? `요청을 처리하지 못했어요. (${res.status})`,
  )
}

export function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : '알 수 없는 오류가 났어요.'
}
