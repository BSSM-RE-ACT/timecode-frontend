import { Button } from '@timecode/ui'
import { errorText } from './api'

export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex h-64 flex-col items-center justify-center gap-3 text-sm text-fg-secondary"
    >
      {errorText(error)}
      <Button size="sm" variant="secondary" onClick={onRetry}>
        다시 시도
      </Button>
    </div>
  )
}

export function Skeleton() {
  return (
    <div role="status" aria-label="불러오는 중" className="flex flex-col gap-8">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-44 animate-pulse rounded-md bg-subtle" />
      ))}
    </div>
  )
}
