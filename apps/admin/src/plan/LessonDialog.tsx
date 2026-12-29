import { useState } from 'react'
import { cn } from '@timecode/ui'
import { FormDialog, inputClass } from '../master/ui'
import {
  editLesson,
  MAX_BLOCK,
  nextId,
  parseBlocks,
  saveLesson,
  twinsOf,
  type Plan,
  type PlanLesson,
} from './model'
import type { PlanData } from './usePlanData'

type Props = {
  plan: Plan
  data: PlanData
  /** null 이면 새 수업 */
  lesson: PlanLesson | null
  /** 목록에서 고른 학급. 새 수업의 기본값 */
  groupId: number
  onSave: (plan: Plan) => void
  onClose: () => void
}

export function LessonDialog({ plan, data, lesson, groupId, onSave, onClose }: Props) {
  const [groupIds, setGroupIds] = useState(lesson?.groupIds ?? (groupId ? [groupId] : []))
  const [together, setTogether] = useState((lesson?.groupIds.length ?? 0) > 1)
  const [subjectId, setSubjectId] = useState(lesson?.subjectId ?? 0)
  const [teacherIds, setTeacherIds] = useState(lesson?.teacherIds ?? [])
  const [roomId, setRoomId] = useState(lesson?.roomId ?? null)
  const [text, setText] = useState(lesson?.blocks.join('+') ?? '1+1+1')
  const [error, setError] = useState('')
  const blocks = parseBlocks(text)
  const twins = lesson ? [...twinsOf(plan, lesson, groupIds).keys()].sort((a, b) => a - b) : []

  const toggle = (id: number) =>
    setGroupIds(groupIds.includes(id) ? groupIds.filter((g) => g !== id) : [...groupIds, id])

  const submit = () => {
    if (!groupIds.length) return setError('학급을 골라 주세요.')
    if (!subjectId) return setError('과목을 골라 주세요.')
    if (!blocks) return setError(`묶음은 1~${MAX_BLOCK} 숫자를 +로 이어 적어 주세요. 예: 3+1`)
    const sorted = [...groupIds].sort((a, b) => a - b)
    const common = { subjectId, teacherIds: [...teacherIds].sort((a, b) => a - b), roomId, blocks }
    if (lesson) return onSave(editLesson(plan, lesson, common, sorted, together))
    const targets = together ? [sorted] : sorted.map((g) => [g])
    onSave(
      targets.reduce((p, ids) => saveLesson(p, { ...common, id: nextId(p), groupIds: ids }), plan),
    )
  }

  const field = 'flex flex-col gap-1.5 text-[13px] text-fg-secondary'
  return (
    <FormDialog
      title={lesson ? '수업 수정' : '수업 추가'}
      submitLabel="저장"
      pending={false}
      error={error}
      onSubmit={submit}
      onClose={onClose}
    >
      <fieldset className={field}>
        <legend className="mb-1.5">
          학급{' '}
          {lesson ? '(여러 반을 고르면 함께 고쳐요)' : '(여러 반을 고르면 반마다 하나씩 만들어요)'}
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {data.groups.map((g) => {
            const on = groupIds.includes(g.id)
            return (
              <button
                key={g.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(g.id)}
                className={cn(
                  'h-8 rounded-md border px-2.5',
                  on
                    ? 'border-brand-500 bg-brand-50 font-medium text-brand-600'
                    : 'border-line-strong',
                )}
              >
                {g.code}
              </button>
            )
          })}
        </div>
        {groupIds.length > 1 && (
          <label className="mt-1 flex items-center gap-2 text-fg">
            <input
              type="checkbox"
              checked={together}
              onChange={(e) => setTogether(e.target.checked)}
            />
            같은 시간에 함께 듣는 합반이에요
          </label>
        )}
        {lesson && twins.length > 0 && (
          <p className="mt-1 text-xs">
            {twins.map(data.group).join(', ')}의 원래 {data.subject(lesson.subjectId)} 수업은 이
            수업으로 바뀌어요.
          </p>
        )}
      </fieldset>
      <label className={field}>
        과목
        <select
          className={inputClass}
          value={subjectId}
          onChange={(e) => setSubjectId(Number(e.target.value))}
        >
          <option value={0}>고르기</option>
          {data.subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <div className={field}>
        <label htmlFor="plan-teacher">교사 (함께 가르치면 더 골라 주세요)</label>
        {teacherIds.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {teacherIds.map((id) => (
              <li key={id}>
                <button
                  type="button"
                  aria-label={`${data.teacher(id)} 빼기`}
                  className="h-8 rounded-md border border-line-strong px-2.5 text-fg hover:bg-subtle"
                  onClick={() => setTeacherIds(teacherIds.filter((t) => t !== id))}
                >
                  {data.teacher(id)} ✕
                </button>
              </li>
            ))}
          </ul>
        )}
        <select
          id="plan-teacher"
          className={inputClass}
          value={0}
          onChange={(e) => setTeacherIds([...teacherIds, Number(e.target.value)])}
        >
          <option value={0}>교사 더하기</option>
          {data.teachers
            .filter((t) => !teacherIds.includes(t.id))
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.subjects?.length ? ` (${t.subjects.join(', ')})` : ''}
              </option>
            ))}
        </select>
      </div>
      <label className={field}>
        교실
        <select
          className={inputClass}
          value={roomId ?? 0}
          onChange={(e) => setRoomId(Number(e.target.value) || null)}
        >
          <option value={0}>홈교실</option>
          {data.rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      <label className={field}>
        묶음
        <input
          className={cn(inputClass, 'font-mono')}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <span className="text-xs text-fg-muted">
          {blocks
            ? `주 ${blocks.reduce((a, b) => a + b, 0)}시간. `
            : `1~${MAX_BLOCK} 숫자를 +로 이어 적어 주세요. `}
          3+1이면 3교시 이어서 한 번, 1교시 한 번이에요.
        </span>
      </label>
    </FormDialog>
  )
}
