import { useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import type { BoardRead, FreeTeachersRead } from '@timecode/api'
import { cn } from '@timecode/ui'
import { query, request } from '../../schedule/http'
import { hasLesson } from './changeForm'

type FreeTeacher = FreeTeachersRead['periods'][number]['teachers'][number]
/** 처음에 보여 주는 교사 수. 앞쪽이 가장 알맞은 교사다 */
const FEW = 5
type Slot = { date: string; period_number: number }

/** 그 학년에서 같은 과목을 가르치는 교사들 */
function sameSubject(board: BoardRead, groupId: number, subjectId: number | null) {
  const grade = board.groups.find((g) => g.id === groupId)?.grade
  const ids = new Set(board.groups.filter((g) => g.grade === grade).map((g) => g.id))
  return new Set(
    board.days.flatMap((d) =>
      d.cells
        .filter((c) => hasLesson(c) && c.subject_id === subjectId && ids.has(c.group_id))
        .flatMap((c) => c.teacher_ids),
    ),
  )
}

/** 고른 시간에 모두 비어 있는 교사. 같은 과목 교사가 먼저(같은 학년부터), 그다음 그날 수업이 적은 순 */
export function SubstituteList({
  slots,
  lessons,
  board,
  value,
  onChange,
}: {
  slots: Slot[]
  lessons: { group_id: number; subject_id: number | null }[]
  board: BoardRead
  value: number | null
  onChange: (id: number) => void
}) {
  const [word, setWord] = useState('')
  const [expanded, setExpanded] = useState(false)
  const free = useQueries({
    queries: slots.map(({ date, period_number }) => ({
      queryKey: ['admin', 'free-teachers', date, period_number],
      queryFn: () =>
        request<FreeTeachersRead>('GET', `/api/free/teachers${query({ date, period_number })}`),
    })),
  })
  if (free.some((q) => q.isError))
    return <p className="text-sm text-cancel-fg">공강 교사를 불러오지 못했어요.</p>
  if (free.some((q) => q.isPending)) return <p className="text-sm text-fg-muted">불러오는 중…</p>

  const lists = free.map((q) => q.data?.periods[0]?.teachers ?? [])
  // 같은 학년에서 가르치면 2, 다른 학년에서 가르치면 1
  const peers = lessons.map((l) => {
    const near = sameSubject(board, l.group_id, l.subject_id)
    const name = board.subjects.find((s) => s.id === l.subject_id)?.name
    return (t: FreeTeacher) => (near.has(t.id) ? 2 : name && t.subjects.includes(name) ? 1 : 0)
  })
  const all = (lists[0] ?? [])
    .filter((t) => lists.every((list) => list.some((x) => x.id === t.id)))
    .map((t) => ({ ...t, peer: Math.min(...peers.map((rank) => rank(t))) }))
    .sort((a, b) => b.peer - a.peer)
  const found = all.filter((t) => t.name.includes(word.trim()))
  const shown = expanded ? found : found.slice(0, FEW)

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[13px] text-fg-muted">
        {all.some((t) => t.peer > 0) && '같은 과목 교사 먼저, '}그날 수업이 적은 순이에요.
      </p>
      {expanded && (
        <input
          type="search"
          aria-label="교사 찾기"
          placeholder="교사 이름으로 찾기"
          className="h-10 rounded-md border border-line-strong bg-surface px-3 text-sm"
          value={word}
          onChange={(e) => setWord(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
        />
      )}
      <div className="max-h-60 overflow-y-auto border-y border-line-strong">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-surface text-xs text-fg-muted">
            <tr>
              <th className="w-9" />
              <th className="py-2 font-normal">교사</th>
              <th className="py-2 font-normal">과목</th>
              <th className="py-2 pr-2 text-right font-normal">그날 수업</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((t) => (
              <tr
                key={t.id}
                onClick={() => onChange(t.id)}
                className={cn(
                  'cursor-pointer border-t border-line',
                  value === t.id ? 'bg-brand-50 font-medium' : 'hover:bg-subtle',
                )}
              >
                <td className="py-2.5 pl-2">
                  <input
                    type="radio"
                    name="substitute"
                    aria-label={t.name}
                    className="accent-brand-500"
                    checked={value === t.id}
                    onChange={() => onChange(t.id)}
                  />
                </td>
                <td>
                  {t.name}
                  {t.peer > 0 && <span className="ml-2 text-xs text-brand-600">같은 과목</span>}
                </td>
                <td className="max-w-32 truncate text-xs text-fg-muted">{t.subjects.join(', ')}</td>
                <td className="pr-2 text-right text-xs text-fg-secondary">{t.day_hours}시간</td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && (
          <p className="px-2 py-4 text-sm text-fg-muted">
            {all.length
              ? '찾는 교사가 없어요.'
              : slots.length > 1
                ? '이 시간에 모두 비어 있는 교사가 없어요. 시간을 나눠서 골라 주세요.'
                : '이 시간에 비어 있는 교사가 없어요.'}
          </p>
        )}
      </div>
      {!expanded && all.length > FEW && (
        <button
          type="button"
          className="w-fit text-[13px] text-fg-muted hover:text-fg"
          onClick={() => setExpanded(true)}
        >
          {all.length - FEW}명 더 보기
        </button>
      )}
    </div>
  )
}
