/** 말로 시간표 물어보기 (백엔드 app/schemas/ask.py, TCB-44). 답은 모두 시간표에서 찾은 값이다. */
export type AskQuestion = {
  text: string
  /** 질문에 학급이 없을 때 쓸 내 반. 예: '1-2' */
  my_class?: string
}

export type AskLesson = {
  date: string
  period_number: number
  group: string
  subject: string | null
  teachers: string[]
  room: string | null
  status: 'normal' | 'changed' | 'cancelled' | 'event'
  /** 바뀐 수업이면 원래 수업 */
  before: string | null
}

export type AskAnswer = {
  /** null 이면 questions 를 보여 준다 */
  answer: string | null
  questions: string[]
  notes: string[]
  lessons: AskLesson[]
}
