import { useEffect, useRef } from 'react'
import type { InputHTMLAttributes, ReactNode } from 'react'
import { AlertBanner, Button, cn } from '@timecode/ui'
import { errorText } from '../http'

export const inputClass =
  'h-10 rounded-md border border-line-strong bg-canvas px-3 text-sm text-fg placeholder:text-fg-muted disabled:bg-subtle disabled:text-fg-secondary'

export function SearchInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input type="search" className={cn(inputClass, 'w-full max-w-80')} {...props} />
}

export function Badge({ tone, children }: { tone?: 'error' | 'changed'; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-block rounded border px-1.5 py-0.5 text-xs leading-[1.4] whitespace-nowrap',
        !tone && 'border-line-strong text-fg-secondary',
        tone === 'error' && 'border-line-strong text-cancel-fg',
        tone === 'changed' && 'border-changed bg-changed-bg text-changed-fg',
      )}
    >
      {children}
    </span>
  )
}

export type Column<T> = { label: string; render: (row: T) => ReactNode; className?: string }

type TableProps<T> = {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string | number
  empty: string
  /** 스크린리더용 표 이름 */
  label: string
}

export function Table<T>({ columns, rows, rowKey, empty, label }: TableProps<T>) {
  if (rows.length === 0)
    return (
      <p className="flex h-32 items-center justify-center rounded-md border border-dashed border-line-strong px-4 text-center text-sm text-fg-muted">
        {empty}
      </p>
    )
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm leading-[1.5]" aria-label={label}>
        <thead>
          <tr className="border-b border-line-strong text-[13px] text-fg-muted">
            {columns.map((c) => (
              <th key={c.label} scope="col" className="py-2 pr-4 font-normal whitespace-nowrap">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className="border-b border-line">
              {columns.map((c) => (
                <td key={c.label} className={cn('py-3 pr-4 whitespace-nowrap', c.className)}>
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function RowButton({ children, ...props }: React.ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className="rounded px-1.5 py-1 text-[13px] text-fg-secondary hover:bg-subtle hover:text-fg"
      {...props}
    >
      {children}
    </button>
  )
}

type QueryLike = { isPending: boolean; error: unknown; refetch: () => unknown }

/** 여러 조회를 한 번에: 불러오는 중 → 실패(다시 시도) → 내용 */
export function QueryGate({ queries, children }: { queries: QueryLike[]; children: ReactNode }) {
  const failed = queries.filter((q) => q.error)
  if (failed.length > 0)
    return (
      <AlertBanner
        tone="error"
        label="오류"
        action={
          <button type="button" onClick={() => failed.forEach((q) => q.refetch())}>
            다시 시도
          </button>
        }
      >
        {errorText(failed[0]!.error)}
      </AlertBanner>
    )
  if (queries.some((q) => q.isPending))
    return (
      <p role="status" className="py-10 text-center text-sm text-fg-muted">
        불러오는 중…
      </p>
    )
  return children
}

type DialogProps = {
  title: string
  children: ReactNode
  error?: unknown
  submitLabel: string
  pending: boolean
  onSubmit: () => void
  onClose: () => void
}

/** 입력·확인 모달. 열려 있는 동안에만 렌더링한다. */
export function FormDialog(props: DialogProps) {
  const { title, children, error, submitLabel, pending, onSubmit, onClose } = props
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
      className="m-auto w-[calc(100%-2rem)] max-w-[440px] rounded-lg border border-line bg-canvas p-6 text-fg backdrop:bg-fg/20"
    >
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          onSubmit()
        }}
      >
        <h2 className="text-lg leading-[1.4] font-bold">{title}</h2>
        {children}
        {!!error && (
          <p role="alert" className="text-sm leading-[1.5] text-cancel-fg">
            {typeof error === 'string' ? error : errorText(error)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
            취소
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? '처리 중…' : submitLabel}
          </Button>
        </div>
      </form>
    </dialog>
  )
}
