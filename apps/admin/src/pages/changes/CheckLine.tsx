import { periodName, type ChangeValidation } from '@timecode/api'
import { cn } from '@timecode/ui'
import { oncePerBlock } from '../../timetable/week'

type Props = { isFetching: boolean; error: Error | null; data?: ChangeValidation }

/** 작은 창에서 저장 버튼 옆에 보여 주는 충돌 확인 결과 */
export function CheckLine({ isFetching, error, data }: Props) {
  const issues = data ? oncePerBlock(data.ok ? data.warnings : data.conflicts) : []
  const [tone, lines] = error
    ? ['text-cancel-fg', [error.message]]
    : isFetching || !data
      ? ['text-fg-muted', ['겹치는 수업이 있는지 확인하는 중…']]
      : issues.length
        ? [
            data.ok ? 'text-changed-fg' : 'text-cancel-fg',
            issues.map((i) =>
              i.period_number ? `${periodName(i.period_number)} — ${i.message}` : i.message,
            ),
          ]
        : ['text-success-fg', ['겹치는 교사·교실이 없어요.']]
  return (
    <ul aria-live="polite" className={cn('max-h-24 overflow-y-auto text-sm', tone as string)}>
      {(lines as string[]).map((line, i) => (
        <li key={i}>{line}</li>
      ))}
    </ul>
  )
}
