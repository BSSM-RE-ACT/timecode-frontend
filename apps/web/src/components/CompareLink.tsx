import { Link } from 'react-router'
import type { CompareKind } from './CompareTables'
import { SwapIcon } from './SwapIcon'

type Props = { kind: CompareKind; id: number | 'me'; week: string }

export function CompareLink({ kind, id, week }: Props) {
  return (
    <Link
      to={`/compare?${new URLSearchParams({ type: kind, a: String(id), week })}`}
      className="flex min-h-11 shrink-0 items-center text-[13px] font-medium md:min-h-8 md:font-normal md:text-fg-secondary"
    >
      <span className="flex h-8 items-center gap-1 rounded-md border border-line-strong px-2.5 hover:bg-subtle">
        <SwapIcon /> 비교
      </span>
    </Link>
  )
}
