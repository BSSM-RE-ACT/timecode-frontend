import type { FeedbackCreate, FeedbackKind, FeedbackPage } from '@timecode/api'

export const MIN_LENGTH = 10
export const MAX_LENGTH = 1000
const MIN_LETTERS = 5

export type AnswerKey = 'situation' | 'detail' | 'expected'
export type FeedbackDraft = Omit<FeedbackCreate, 'kind'> & { kind: FeedbackKind | null }

type Question = { key: AnswerKey; label: string; hint: string; example: string }

/** 종류마다 묻는 것이 다르다. 모두 필수이고 백엔드도 같은 기준으로 확인한다. */
export const QUESTIONS: Record<FeedbackKind, Question[]> = {
  bug: [
    {
      key: 'situation',
      label: '무엇을 하던 중이었나요?',
      hint: '반·날짜·누른 버튼을 순서대로 적어 주세요.',
      example: '예: 2학년 3반 시간표에서 ‘다음 주’를 눌렀어요.',
    },
    {
      key: 'detail',
      label: '어떤 문제가 생겼나요?',
      hint: '화면에 보인 그대로, 매번 그런지도 적어 주세요.',
      example: '예: 수요일 4교시가 빈칸으로 나와요. 새로고침해도 똑같아요.',
    },
    {
      key: 'expected',
      label: '원래 어떻게 나와야 하나요?',
      hint: '맞는 내용을 알면 함께 적어 주세요.',
      example: '예: 수요일 4교시에 국어가 보여야 해요.',
    },
  ],
  idea: [
    {
      key: 'detail',
      label: '지금 어떤 점이 불편한가요?',
      hint: '언제, 무엇을 할 때 불편한지 적어 주세요.',
      example: '예: 이동 수업 때 교실을 찾으려면 화면을 두 번 옮겨야 해요.',
    },
    {
      key: 'expected',
      label: '어떻게 바뀌면 좋을까요?',
      hint: '바라는 화면이나 동작을 적어 주세요.',
      example: '예: 오늘 화면에서 교실 이름이 바로 크게 보이면 좋겠어요.',
    },
  ],
  etc: [
    {
      key: 'detail',
      label: '하고 싶은 말을 적어 주세요',
      hint: '좋았던 점도 어떤 부분인지 적어 주시면 도움이 돼요.',
      example: '예: 바뀐 수업이 노란색으로 보여서 바로 알아볼 수 있었어요.',
    },
  ],
}

/** 답이 충분한지. 부족하면 무엇이 모자란지 알려 준다. */
export function answerProblem(text: string): string | null {
  const answer = text.trim()
  if (!answer) return '내용을 적어 주세요.'
  if (answer.length < MIN_LENGTH) return `${MIN_LENGTH - answer.length}자만 더 적어 주세요.`
  if (new Set(answer.replace(/\s/g, '')).size < MIN_LETTERS) return '조금 더 자세히 적어 주세요.'
  return null
}

const PAGE_BY_PATH: Record<string, FeedbackPage> = {
  '/today': 'today',
  '/weekly': 'weekly',
  '/weekly/teachers': 'teachers',
  '/weekly/rooms': 'rooms',
  '/compare': 'compare',
  '/ask': 'ask',
  '/free': 'free',
  '/teacher/me': 'me',
  '/teacher/login': 'login',
}

/** 피드백을 열기 전에 보던 화면을 미리 골라 둔다 */
export const pageFromPath = (path: unknown): FeedbackPage =>
  (typeof path === 'string' && PAGE_BY_PATH[path]) || 'other'

/** 고른 종류의 질문에 답한 것만 보낸다. 종류를 바꾸기 전에 쓴 답은 화면에만 남아 있다. */
export function toBody(draft: FeedbackDraft, kind: FeedbackKind): FeedbackCreate {
  const asked = new Set(QUESTIONS[kind].map((q) => q.key))
  const pick = (key: AnswerKey) => (asked.has(key) ? draft[key].trim() : '')
  return {
    kind,
    page: draft.page,
    situation: pick('situation'),
    detail: pick('detail'),
    expected: pick('expected'),
  }
}

export async function sendFeedback(body: FeedbackCreate): Promise<void> {
  const res = await fetch('/api/feedback', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => null)
  if (!res) throw new Error('서버에 연결할 수 없어요. 쓴 내용은 그대로 있으니 다시 보내 주세요.')
  if (res.status === 429) throw new Error('지금 요청이 많아요. 1분 뒤에 다시 보내 주세요.')
  if (res.status === 503) throw new Error('점검 중이라 받을 수 없어요. 잠시 뒤 다시 보내 주세요.')
  if (!res.ok) throw new Error('보내지 못했어요. 쓴 내용은 그대로 있으니 다시 보내 주세요.')
}
