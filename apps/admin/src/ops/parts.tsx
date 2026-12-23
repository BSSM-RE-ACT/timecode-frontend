import { useEffect, useRef, type ReactNode } from 'react'
import { Button, cn } from '@timecode/ui'

/** 소제목 + 오른쪽 보조 */
export function Section({
  title,
  aside,
  children,
  className,
}: {
  title: string
  aside?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('flex min-w-0 flex-col gap-3', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] leading-[1.4] font-bold text-fg">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

type QueryLike<T> = {
  data: T | undefined
  isPending: boolean
  isError: boolean
  error: Error | null
  refetch: () => unknown
}

/** 불러오는 중·실패를 한 곳에서 처리한다. 이미 받은 데이터가 있으면 그대로 보여 준다. */
export function QueryView<T>({
  query,
  children,
}: {
  query: QueryLike<T>
  children: (data: T) => ReactNode
}) {
  if (query.data !== undefined) return children(query.data)
  if (query.isError)
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-3 py-6 text-sm text-fg-secondary"
      >
        {query.error?.message ?? '불러오지 못했어요.'}
        <Button variant="secondary" size="sm" onClick={() => query.refetch()}>
          다시 시도
        </Button>
      </div>
    )
  return <p className="py-6 text-sm text-fg-muted">불러오는 중…</p>
}

export type Column<T> = {
  head: string
  cell: (row: T) => ReactNode
  className?: string
}

/** 가로줄만 있는 표. 좁은 화면에서는 표만 옆으로 밀린다. */
export function Table<T>({
  columns,
  rows,
  rowKey,
  empty,
  minWidth = 'min-w-[520px]',
}: {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string | number
  empty: string
  minWidth?: string
}) {
  if (rows.length === 0)
    return <p className="border-y border-line py-6 text-sm text-fg-muted">{empty}</p>
  return (
    <div className="overflow-x-auto">
      <table className={cn('w-full text-left text-sm leading-[1.5]', minWidth)}>
        <thead>
          <tr className="border-b border-line-strong text-[13px] text-fg-muted">
            {columns.map((c) => (
              <th key={c.head} scope="col" className="py-2 pr-3 font-normal whitespace-nowrap">
                {c.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className="border-b border-line">
              {columns.map((c) => (
                <td key={c.head} className={cn('h-[46px] py-2 pr-3 text-fg', c.className)}>
                  {c.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export const TIME_CELL = 'font-mono text-[13px] whitespace-nowrap text-fg-secondary'

export function Tag({
  tone = 'default',
  children,
}: {
  tone?: 'default' | 'ok' | 'error' | 'muted'
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex rounded-sm border border-line-strong px-1.5 py-0.5 text-xs leading-[1.4] whitespace-nowrap',
        tone === 'default' && 'text-fg',
        tone === 'ok' && 'text-success-fg',
        tone === 'error' && 'text-cancel-fg',
        tone === 'muted' && 'text-fg-muted',
      )}
    >
      {children}
    </span>
  )
}

/** 표 안의 글자 버튼 */
export function RowButton({
  tone = 'default',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'default' | 'brand' | 'danger' }) {
  return (
    <button
      type="button"
      className={cn(
        'text-[13px] font-medium whitespace-nowrap hover:underline disabled:text-fg-muted disabled:no-underline',
        tone === 'default' && 'text-fg-secondary',
        tone === 'brand' && 'text-brand-500',
        tone === 'danger' && 'text-cancel-fg',
        className,
      )}
      {...props}
    />
  )
}

export const FIELD =
  'h-9 rounded-md border border-line-strong bg-canvas px-2.5 text-sm text-fg outline-offset-2'

/** 확인이 필요한 결정용 모달 */
export function ConfirmModal({
  title,
  children,
  confirmLabel,
  danger,
  pending,
  error,
  onConfirm,
  onClose,
}: {
  title: string
  children: ReactNode
  confirmLabel: string
  danger?: boolean
  pending: boolean
  error?: Error | null
  onConfirm: () => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        if (!pending) onClose()
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-[420px] rounded-lg bg-canvas p-6 text-fg backdrop:bg-fg/30"
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          onConfirm()
        }}
      >
        <h2 className="text-[17px] leading-[1.4] font-bold">{title}</h2>
        <div className="flex flex-col gap-3 text-sm leading-[1.6] text-fg-secondary">
          {children}
        </div>
        {error && (
          <p role="alert" className="text-sm text-cancel-fg">
            {error.message}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
            닫기
          </Button>
          <Button
            type="submit"
            disabled={pending}
            className={danger ? 'bg-cancel-fg! hover:opacity-90' : undefined}
          >
            {pending ? '처리 중…' : confirmLabel}
          </Button>
        </div>
      </form>
    </dialog>
  )
}
