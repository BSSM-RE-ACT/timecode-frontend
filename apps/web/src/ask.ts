import type { AskAnswer, AskLesson, AskQuestion } from '@timecode/api'
import type { StudentClass } from './student-preferences'

export async function ask(text: string, selected: StudentClass | null): Promise<AskAnswer> {
  const body: AskQuestion = { text }
  if (selected) body.my_class = `${selected.grade}-${selected.classNumber}`
  const res = await fetch('/api/ask', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => null)
  if (!res) throw new Error('서버에 연결할 수 없어요. 잠시 뒤 다시 시도해 주세요.')
  if (res.status === 429) throw new Error('요청이 너무 많아요. 잠시 뒤 다시 시도해 주세요.')
  if (!res.ok) throw new Error('지금은 답할 수 없어요. 잠시 뒤 다시 시도해 주세요.')
  return (await res.json()) as AskAnswer
}

const WEEKDAYS = '일월화수목금토'

export function dayLabel(date: string) {
  const [, month, day] = date.split('-').map(Number)
  return `${month}/${day}(${WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]})`
}

/** 날짜순으로 온 수업을 날짜별로 묶는다 */
export function byDate(lessons: AskLesson[]): [string, AskLesson[]][] {
  const days = new Map<string, AskLesson[]>()
  for (const lesson of lessons) days.set(lesson.date, [...(days.get(lesson.date) ?? []), lesson])
  return [...days]
}
