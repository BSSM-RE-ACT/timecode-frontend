import { Button } from '@timecode/ui'
import { WeeklyRequestError } from '../timetable-targets'

type Props = {
  label: string
  error: Error | null
  onRetry: () => void
}

export function WeeklyQueryStatus({ label, error, onRetry }: Props) {
  if (error) {
    return (
      <div className="flex flex-wrap items-center gap-3 py-2">
        <p className="text-sm text-fg-secondary" role="alert">
          {error instanceof WeeklyRequestError && error.status === 429
            ? '요청이 많아요. 잠시 후 다시 시도해 주세요.'
            : label + ' 조회에 실패했어요.'}
        </p>
        <Button
          type="button"
          variant="secondary"
          className="min-h-11 md:min-h-10"
          onClick={onRetry}
        >
          다시 시도
        </Button>
      </div>
    )
  }

  return (
    <div role="status" className="space-y-2 py-2 motion-safe:animate-pulse">
      <span className="sr-only">{label} 불러오는 중</span>
      <div className="h-3 w-2/3 rounded bg-line" />
      <div className="h-3 w-1/3 rounded bg-line" />
    </div>
  )
}
