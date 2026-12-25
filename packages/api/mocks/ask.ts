import { http, HttpResponse } from 'msw'
import type { AskAnswer, AskLesson, AskQuestion } from '../src/ask'
import type { TimetableDay } from './timetable'
import sample from './data/sample-timetable.json'

/** 물어보기 목. 모델 대신 학급·교시 숫자와 '바뀐'만 가려서 샘플 주(화 11/17이 오늘)에서 찾는다. */
function answer({ text, my_class }: AskQuestion): AskAnswer {
  const empty: AskAnswer = { answer: null, questions: [], notes: [], lessons: [] }
  const code = text.match(/[1-3]-\d/)?.[0] ?? my_class
  const group = sample.groups.find((g) => g.code === code)
  if (/안녕|고마워/.test(text))
    return { ...empty, questions: ['시간표에 대해 물어봐 주세요. 예: 1-2 내일 3교시 뭐야?'] }
  if (!group) return { ...empty, questions: ['어느 반인지 알려 주세요. 예: 1-2 내일 3교시 뭐야?'] }
  const changed = /바뀐|변경|휴강/.test(text)
  const period = Number(text.match(/(\d)교시/)?.[1] ?? 0)
  const all = sample.timetables.groups as unknown as Record<string, TimetableDay[]>
  const week = all[String(group.id)] ?? []
  const days = changed ? week : week.slice(text.includes('내일') ? 2 : 1).slice(0, 1)
  const lessons = days.flatMap((d) =>
    d.cells
      .filter((c) => (!period || c.period_number === period) && (!changed || c.changed))
      .map((c): AskLesson => ({
        date: d.date,
        period_number: c.period_number,
        group: c.group.name,
        subject: c.subject?.name ?? null,
        teachers: c.teachers.map((t) => t.name),
        room: c.room?.name ?? null,
        status: c.status,
        before: c.original
          ? [c.original.subject?.name, c.original.teachers.map((t) => t.name).join(', ')]
              .filter(Boolean)
              .join(' · ')
          : null,
      })),
  )
  const what = changed ? '바뀐 수업' : '수업'
  return {
    ...empty,
    lessons,
    answer: `${group.name}: ${what}${lessons.length ? ` ${lessons.length}개예요.` : '이 없어요.'}`,
  }
}

export const askHandlers = [
  http.post('/api/ask', async ({ request }) =>
    HttpResponse.json(answer((await request.json()) as AskQuestion)),
  ),
]
