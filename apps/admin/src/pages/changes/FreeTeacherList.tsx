import { useQuery } from '@tanstack/react-query'
import type { FreeTeachersRead } from '@timecode/api'
import { cn } from '@timecode/ui'
import { query, request } from '../../schedule/http'
import { FieldGroup } from './fields'

/** 그 시간에 비어 있는 교사. 그날 수업이 적은 순서로 온다 */
export function FreeTeacherList({
  date,
  period,
  value,
  onChange,
}: {
  date: string
  period: number
  value: number | null
  onChange: (id: number) => void
}) {
  const free = useQuery({
    queryKey: ['admin', 'free-teachers', date, period],
    queryFn: () =>
      request<FreeTeachersRead>(
        'GET',
        `/api/free/teachers${query({ date, period_number: period })}`,
      ),
  })
  const teachers = free.data?.periods[0]?.teachers ?? []
  return (
    <FieldGroup label="보강 교사 (공강, 그날 수업이 적은 순)">
      {free.isPending ? (
        <p className="text-sm text-fg-muted">불러오는 중…</p>
      ) : free.isError ? (
        <p className="text-sm text-cancel-fg">공강 교사를 불러오지 못했어요.</p>
      ) : teachers.length === 0 ? (
        <p className="text-sm text-fg-muted">이 시간에 비어 있는 교사가 없어요.</p>
      ) : (
        <div className="max-h-60 overflow-y-auto rounded-md border border-line-strong">
          {teachers.map((t) => (
            <label
              key={t.id}
              className={cn(
                'flex cursor-pointer items-center gap-3 border-b border-line px-3 py-2.5 text-sm text-fg last:border-b-0',
                value === t.id ? 'bg-subtle font-medium' : 'hover:bg-subtle/60',
              )}
            >
              <input
                type="radio"
                name="free-teacher"
                className="accent-brand-500"
                checked={value === t.id}
                onChange={() => onChange(t.id)}
              />
              <span>{t.name}</span>
              <span className="min-w-0 flex-1 truncate text-xs font-normal text-fg-muted">
                {t.subjects.join(', ')}
              </span>
              <span className="text-xs font-normal text-fg-secondary">{t.day_hours}시간</span>
            </label>
          ))}
        </div>
      )}
    </FieldGroup>
  )
}
