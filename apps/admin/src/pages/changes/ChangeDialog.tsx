import { useEffect, useRef, type ReactNode } from 'react'
import { Button, cn } from '@timecode/ui'

type Props = {
  title: string
  children: ReactNode
  submitLabel?: string
  disabled?: boolean
  pending?: boolean
  /** 저장 버튼 옆에 늘 보이는 확인 결과 */
  status?: ReactNode
  /** 저장이 거절된 이유 */
  error?: string | null
  wide?: boolean
  onSubmit: () => void
  onClose: () => void
}

/** 시간표 칸을 누르고 메뉴를 고르면 뜨는 작은 창 */
export function ChangeDialog(p: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={p.title}
      onClose={p.onClose}
      className={cn(
        'm-auto max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-md bg-surface text-fg backdrop:bg-fg/30',
        p.wide ? 'w-[min(760px,calc(100vw-2rem))]' : 'w-[min(480px,calc(100vw-2rem))]',
      )}
    >
      <form
        className="flex flex-col gap-5 p-6"
        onSubmit={(e) => {
          e.preventDefault()
          if (!p.disabled && !p.pending) p.onSubmit()
        }}
      >
        <h2 className="text-[17px] leading-[1.4] font-bold tracking-[-0.01em]">{p.title}</h2>
        {p.children}
        <div className="sticky bottom-0 -mx-6 -mb-6 flex items-center gap-4 border-t border-line bg-surface px-6 py-4">
          <div className="min-w-0 flex-1">
            {p.error ? (
              <p role="alert" className="text-sm text-cancel-fg">
                {p.error}
              </p>
            ) : (
              p.status
            )}
          </div>
          <Button type="button" variant="secondary" onClick={p.onClose}>
            닫기
          </Button>
          <Button type="submit" disabled={p.disabled || p.pending}>
            {p.pending ? '저장 중…' : (p.submitLabel ?? '저장')}
          </Button>
        </div>
      </form>
    </dialog>
  )
}

/** 나이스 창처럼 항목 이름과 값을 줄로 늘어놓은 표 */
export function InfoRows({ title, rows }: { title?: string; rows: [string, ReactNode][] }) {
  return (
    <section className="min-w-0 flex-1">
      {title && <h3 className="mb-2 text-[13px] font-medium text-fg-muted">{title}</h3>}
      <dl className="border-t border-line-strong text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex min-h-11 items-center gap-3 border-b border-line py-1">
            <dt className="w-16 shrink-0 text-[13px] text-fg-muted">{label}</dt>
            <dd className="min-w-0 flex-1">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** 실습처럼 이어진 수업을 한 번에 바꿀지 */
export function TogetherCheck({
  count,
  checked,
  onChange,
}: {
  count: number
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  if (count < 2) return null
  return (
    <label className="flex items-center gap-2 text-sm text-fg">
      <input
        type="checkbox"
        className="accent-brand-500"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      이어진 {count}시간을 함께 바꾸기
    </label>
  )
}

export function MemoInput({
  label = '사유',
  value,
  placeholder = '예: 교사 출장',
  onChange,
}: {
  label?: string
  value: string
  placeholder?: string
  onChange: (value: string) => void
}) {
  return (
    <label className="flex flex-col gap-2 text-[13px] leading-[1.4] font-medium text-fg-muted">
      {label} (로그인한 교직원에게만 보여요)
      <input
        className="h-10 w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-fg"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}
