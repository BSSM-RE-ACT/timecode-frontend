import { createSessionFetch } from '@timecode/api'

/** 관리자 세션으로 부르는 fetch. 401이면 한 번 갱신하고 다시 보낸다. */
export const sessionFetch = createSessionFetch('/api/admin/auth', 'timecode-admin-refresh')
