import { Button } from '@timecode/ui'
import { WeeklyRequestError } from '../timetable-targets'
import { StateMessage } from './StateMessage'

type StatusProps = { error: Error | null; onRetry: () => void }

const isBusy = (error: Error) => error instanceof WeeklyRequestError && error.status === 429

function RetryButton({ onRetry }: { onRetry: () => void }) {
  return (
    <Button variant="secondary" className="min-h-11 md:min-h-10" onClick={onRetry}>
      다시 시도
    </Button>
  )
}

/** 목록처럼 작은 자리의 로딩·에러 */
export function WeeklyQueryStatus({ label, error, onRetry }: StatusProps & { label: string }) {
  if (error) {
    return (
      <div className="flex flex-wrap items-center gap-3 py-2">
        <p className="text-sm text-fg-secondary" role="alert">
          {isBusy(error)
            ? '요청이 많아요. 잠시 후 다시 시도해 주세요.'
            : label + ' 조회에 실패했어요.'}
        </p>
        <RetryButton onRetry={onRetry} />
      </div>
    )
  }

  return (
    <div role="status" className="skeleton space-y-2 py-2">
      <span className="sr-only">{label} 불러오는 중</span>
      <div className="h-3 w-2/3 rounded bg-line" />
      <div className="h-3 w-1/3 rounded bg-line" />
    </div>
  )
}

/** 시간표 자리의 로딩·에러. 로딩은 300ms가 지나야 보인다 (index.css .skeleton) */
export function TimetableStatus({
  error,
  onRetry,
  shape = 'grid',
}: StatusProps & { shape?: 'grid' | 'list' }) {
  if (error) {
    return (
      <StateMessage
        isError
        className="mt-4"
        title={isBusy(error) ? '요청이 많아요' : '시간표를 불러오지 못했어요'}
        description={
          isBusy(error) ? '잠시 후 다시 시도해 주세요' : '인터넷 연결을 확인하고 다시 시도해 주세요'
        }
      >
        <RetryButton onRetry={onRetry} />
      </StateMessage>
    )
  }

  const columns = shape === 'grid' ? 5 : 1
  return (
    <div role="status" className="skeleton mt-4">
      <span className="sr-only">시간표 불러오는 중</span>
      <div className={shape === 'grid' ? 'grid grid-cols-5 gap-1.5' : 'grid gap-1.5'}>
        {Array.from({ length: 7 * columns }, (_, index) => (
          <div key={index} className="h-[52px] rounded-cell bg-subtle md:h-16" />
        ))}
      </div>
    </div>
  )
}
