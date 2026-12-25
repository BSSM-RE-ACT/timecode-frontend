import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useOutletContext } from 'react-router'
import type { AskAnswer, AskLesson } from '@timecode/api'
import { AlertBanner, Button, cn } from '@timecode/ui'
import { ask, byDate, dayLabel } from '../ask'
import type { StudentLayoutContext } from '../components/StudentLayout'
import { formatClass } from '../student-preferences'

const EXAMPLES = ['내일 3교시 뭐야?', '이번 주 바뀐 수업 있어?', '체육 언제야?']

/** 말로 시간표 물어보기 (TCB-44). 답은 시간표에서 찾은 값이고, 질문은 저장하지 않는다. */
export function AskPage() {
  const { preferences } = useOutletContext<StudentLayoutContext>()
  const { selectedClass } = preferences
  const [text, setText] = useState('')
  const question = useMutation({ mutationFn: (q: string) => ask(q, selectedClass) })

  function send(q: string) {
    if (q.trim() && !question.isPending) question.mutate(q.trim())
  }

  return (
    <section className="mt-4 flex w-full max-w-[720px] flex-col gap-5 md:mt-0">
      <div>
        <h1 className="text-xl font-bold tracking-[-0.01em] md:text-2xl">시간표 물어보기</h1>
        <p className="mt-1.5 text-sm text-fg-secondary">
          {selectedClass
            ? `반을 말하지 않으면 ${formatClass(selectedClass)}으로 찾아요.`
            : '반을 함께 적어 주세요. 예: 1-2 내일 3교시 뭐야?'}
        </p>
      </div>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          send(text)
        }}
      >
        <input
          aria-label="질문"
          className="h-11 min-w-0 flex-1 rounded-md border border-line-strong bg-canvas px-3 text-base text-fg placeholder:text-fg-muted md:text-sm"
          maxLength={200}
          enterKeyHint="search"
          autoComplete="off"
          placeholder={EXAMPLES[0]}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Button type="submit" className="h-11" disabled={!text.trim() || question.isPending}>
          {question.isPending ? '찾는 중…' : '물어보기'}
        </Button>
      </form>
      <div className="flex flex-wrap gap-2">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            className="min-h-11 cursor-pointer rounded-md border border-line px-3 text-[13px] text-fg-secondary hover:bg-subtle md:min-h-8"
            onClick={() => {
              setText(example)
              send(example)
            }}
          >
            {example}
          </button>
        ))}
      </div>

      {question.error && (
        <AlertBanner tone="error" label="오류">
          {question.error.message}
        </AlertBanner>
      )}
      {question.data && <Answer data={question.data} />}
    </section>
  )
}

function Answer({ data }: { data: AskAnswer }) {
  return (
    <div className="flex flex-col gap-4" aria-live="polite">
      {data.answer && <p className="text-base leading-[1.5] font-medium">{data.answer}</p>}
      {data.questions.map((q) => (
        <AlertBanner key={q} label="확인">
          {q}
        </AlertBanner>
      ))}
      {data.notes.map((n) => (
        <p key={n} className="text-[13px] text-fg-muted">
          {n}
        </p>
      ))}
      {byDate(data.lessons).map(([date, lessons]) => (
        <section key={date}>
          <h2 className="border-b border-line pb-2 text-[13px] font-medium text-fg-secondary">
            {dayLabel(date)}
          </h2>
          <ul>
            {lessons.map((lesson, i) => (
              <LessonRow key={i} lesson={lesson} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

const STATUS = { normal: null, changed: '변경', cancelled: '휴강', event: '행사' } as const

function LessonRow({ lesson }: { lesson: AskLesson }) {
  const label = STATUS[lesson.status]
  const off = lesson.status === 'cancelled' || lesson.status === 'event'
  return (
    <li
      className={cn(
        'flex items-start gap-4 border-b border-line px-2 py-3 text-sm',
        label && 'bg-changed-bg',
      )}
    >
      <span className="w-12 shrink-0 text-fg-secondary">{lesson.period_number}교시</span>
      <div className="min-w-0 flex-1">
        <p className={cn('font-medium', off && 'text-fg-muted line-through')}>
          {lesson.subject ?? '수업'}
        </p>
        <p className="mt-0.5 text-[13px] text-fg-secondary">
          {[lesson.group, lesson.teachers.join(', '), lesson.room].filter(Boolean).join(' · ')}
        </p>
        {lesson.before && <p className="mt-0.5 text-[13px] text-fg-muted">원래 {lesson.before}</p>}
      </div>
      {label && <span className="shrink-0 text-[13px] font-bold text-changed-fg">{label}</span>}
    </li>
  )
}
