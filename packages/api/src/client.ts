import createClient from 'openapi-fetch'
import type { paths } from './schema'

/**
 * 타입이 붙은 API 클라이언트. 경로·응답 타입은 백엔드 openapi.json에서 생성된다.
 *   const { data, error } = await api.GET('/api/health')
 *
 * baseUrl이 빈 문자열이면 같은 출처(/api) 호출 → 개발 중엔 Vite 프록시, 운영은 같은 도메인.
 */
export function createApi(baseUrl = '') {
  return createClient<paths>({ baseUrl, credentials: 'include' })
}

export type Api = ReturnType<typeof createApi>
