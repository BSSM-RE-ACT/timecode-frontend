import { http, HttpResponse } from 'msw'
import type { AssistantAsk, AssistantDraft, AssistantDrafts, SheetFit } from '../src/assistant'
import { mockBoard, mockFreeTeachers } from './admin-schedule'

/** AI 도우미 목. 모델 대신 '교체'·'휴강'·그 밖(보강)만 가려서 다음 수업일의 첫 수업으로 초안을 만든다. */

function nextDay() {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
  const at = new Date(`${today}T00:00:00Z`)
  do at.setUTCDate(at.getUTCDate() + 1)
  while (at.getUTCDay() === 0 || at.getUTCDay() === 6)
  return at.toISOString().slice(0, 10)
}

function draft(text: string): AssistantDraft {
  const empty = { confidence: 0.95, understood: [], notes: [], changes: [], swap: null }
  const date = nextDay()
  const day = mockBoard(date).days.find((d) => d.date === date)
  const cells = day?.cells.filter((c) => c.status === 'normal') ?? []
  const cell = cells[0]
  if (!cell || /안녕|도와/.test(text))
    return {
      ...empty,
      intent: 'other',
      questions: ['보강·휴강·교실 변경·교체·행사를 적어 주세요. 예: 내일 3교시 김민준 선생님 출장'],
    }
  const label = `${date} ${cell.period_number}교시 수업`
  const understood = [{ label: '날짜', text: '내일', value: date }]
  const at = { date, period_number: cell.period_number, group_id: cell.group_id }
  if (text.includes('교체')) {
    const other = cells.find((c) => c.group_id === at.group_id && c !== cell) ?? cell
    const target = { ...at, period_number: other.period_number }
    return {
      ...empty,
      intent: 'swap',
      understood,
      questions: [],
      swap: {
        source_label: label,
        target_label: `${date} ${other.period_number}교시 수업`,
        swap: { source: at, target, memo: null },
      },
    }
  }
  const change = { ...at, scope: 'group' as const, memo: null }
  if (text.includes('휴강'))
    return {
      ...empty,
      intent: 'cancel',
      understood,
      questions: [],
      changes: [{ label, change: { ...change, type: 'cancel' }, candidates: [] }],
    }
  const teacher_id = cell.teacher_ids[0] ?? null
  const candidates = mockFreeTeachers(date, cell.period_number)
  return {
    ...empty,
    intent: 'substitute',
    understood,
    questions: [],
    changes: [
      {
        label,
        change: { ...change, type: 'substitute', teacher_id, new_teacher_id: null, memo: '출장' },
        candidates,
      },
    ],
  }
}

const FIT: SheetFit = {
  rows: [
    {
      source: '1학년!B2',
      day: '월',
      period: 1,
      group: '1-1',
      subject: '수학',
      teacher: '김가람',
      room: '',
    },
    {
      source: '1학년!B3',
      day: '월',
      period: 2,
      group: '1-1',
      subject: '플밍',
      teacher: '이나래',
      room: '',
    },
  ],
  unknown: [{ field: 'subject', text: '플밍', count: 1, suggestions: ['프로그래밍'] }],
  notes: ["1학년!C4 '체육': 교시를 못 찾음"],
}

export const assistantHandlers = [
  http.post('/api/admin/assistant/drafts', async ({ request }) => {
    const { text } = (await request.json()) as AssistantAsk
    const lines = text.split('\n').filter((line) => line.trim())
    const all = lines.map((line) => ({ text: line, draft: draft(line) }))
    const items = lines.length > 1 ? all.filter((x) => x.draft.intent !== 'other') : all
    const skipped = all.filter((x) => !items.includes(x)).map((x) => x.text)
    return HttpResponse.json({ items, skipped } satisfies AssistantDrafts)
  }),
  http.get('/api/admin/assistant/notice', ({ request }) => {
    const date = new URL(request.url).searchParams.get('date') ?? nextDay()
    const [, month, day] = date.split('-').map(Number)
    return HttpResponse.json({
      date,
      count: 1,
      text: `[시간표 변경 안내] ${month}월 ${day}일\n\n· 1교시 1학년 1반: 수학 담당 김○람 → 이○래`,
    })
  }),
  http.post('/api/admin/assistant/sheet', () => HttpResponse.json(FIT)),
  http.post(
    '/api/admin/assistant/sheet/export',
    () => new HttpResponse(new Blob(['mock']), { status: 200 }),
  ),
]
