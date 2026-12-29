import { http, HttpResponse } from 'msw'
import type { FeedbackCreate, FeedbackRead } from '../src/feedback'

/** 피드백 목. 새로고침하면 처음 상태로 돌아간다. */
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString()

let items: FeedbackRead[] = [
  {
    id: 3,
    kind: 'bug',
    page: 'weekly',
    situation: '2학년 3반 다음 주 시간표를 열었어요.',
    detail: '수요일 4교시가 빈칸으로 나왔어요. 새로고침해도 똑같아요.',
    expected: '원래 있는 국어 수업이 보여야 해요.',
    done: false,
    version: 1,
    created_at: ago(2),
  },
  {
    id: 2,
    kind: 'idea',
    page: 'today',
    situation: null,
    detail: '다음 교시가 몇 분 뒤에 시작하는지 시계를 따로 봐야 해요.',
    expected: '오늘 화면에 남은 시간이 같이 나오면 좋겠어요.',
    done: false,
    version: 1,
    created_at: ago(26),
  },
  {
    id: 1,
    kind: 'etc',
    page: 'other',
    situation: null,
    detail: '덕분에 바뀐 수업을 바로 알 수 있어서 편해요.',
    expected: null,
    done: true,
    version: 2,
    created_at: ago(50),
  },
]

const stale = (id: unknown, version: number) => {
  const item = items.find((f) => String(f.id) === id)
  if (!item) return HttpResponse.json({ detail: '이미 지워졌어요.' }, { status: 404 })
  if (item.version !== version)
    return HttpResponse.json({ detail: '다른 사람이 먼저 수정했어요.' }, { status: 409 })
  return null
}

export const feedbackHandlers = [
  http.post('/api/feedback', async ({ request }) => {
    const body = (await request.json()) as FeedbackCreate
    items = [
      {
        ...body,
        situation: body.situation || null,
        expected: body.expected || null,
        id: Math.max(0, ...items.map((f) => f.id)) + 1,
        done: false,
        version: 1,
        created_at: ago(0),
      },
      ...items,
    ]
    return new HttpResponse(null, { status: 204 })
  }),
  http.get('/api/admin/feedback', ({ request }) => {
    const q = new URL(request.url).searchParams
    return HttpResponse.json(
      items
        .filter(
          (f) =>
            (!q.get('kind') || f.kind === q.get('kind')) &&
            (!q.get('done') || String(f.done) === q.get('done')) &&
            f.id < Number(q.get('before_id') ?? Infinity),
        )
        .slice(0, Number(q.get('limit') ?? 50)),
    )
  }),
  http.patch('/api/admin/feedback/:id', async ({ params, request }) => {
    const { done, version } = (await request.json()) as { done: boolean; version: number }
    const error = stale(params.id, version)
    if (error) return error
    items = items.map((f) =>
      String(f.id) === params.id ? { ...f, done, version: version + 1 } : f,
    )
    return HttpResponse.json(items.find((f) => String(f.id) === params.id))
  }),
  http.delete('/api/admin/feedback/:id', ({ params, request }) => {
    const error = stale(params.id, Number(new URL(request.url).searchParams.get('version')))
    if (error) return error
    items = items.filter((f) => String(f.id) !== params.id)
    return new HttpResponse(null, { status: 204 })
  }),
]
