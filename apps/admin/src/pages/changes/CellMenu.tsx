import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'

export type MenuItem = {
  label: string
  disabled?: string | null
  /** 더보기를 눌러야 보이는 항목 */
  more?: boolean
  run: () => void
}

/** 칸을 누르면 그 자리에 뜨는 메뉴. 못 쓰는 항목은 이유를 title 로 알려 준다 */
export function CellMenu({
  title,
  anchor,
  items,
  onClose,
}: {
  title: string
  anchor: DOMRect
  items: MenuItem[]
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const shown = items.filter((item) => expanded || !item.more)
  const [at, setAt] = useState({ left: anchor.left, top: anchor.bottom + 4 })

  useLayoutEffect(() => {
    const el = ref.current!
    const { width, height } = el.getBoundingClientRect()
    setAt({
      left: Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8)),
      top:
        anchor.bottom + 4 + height > window.innerHeight
          ? Math.max(8, anchor.top - height - 4)
          : anchor.bottom + 4,
    })
    const buttons = el.querySelectorAll<HTMLElement>('button:not(:disabled)')
    buttons[0]?.focus({ preventScroll: true })
  }, [anchor, expanded])

  useEffect(() => {
    const outside = (e: Event) => {
      if (!(e.target instanceof Node && ref.current?.contains(e.target))) onClose()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('scroll', outside, true)
    window.addEventListener('resize', onClose)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('scroll', outside, true)
      window.removeEventListener('resize', onClose)
    }
  }, [onClose])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === 'Tab') return onClose()
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const buttons = [...ref.current!.querySelectorAll<HTMLElement>('button:not(:disabled)')]
    const now = buttons.indexOf(document.activeElement as HTMLElement)
    buttons.at((now + step) % buttons.length)?.focus()
  }

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={title}
      onKeyDown={onKeyDown}
      className="fixed z-50 w-44 rounded-md border border-line-strong bg-surface py-1 text-sm text-fg shadow-lg"
      style={at}
    >
      <p className="truncate px-3 py-1.5 text-xs text-fg-muted">{title}</p>
      {shown.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          disabled={!!item.disabled}
          title={item.disabled ?? undefined}
          onClick={() => {
            onClose()
            item.run()
          }}
          className="block w-full px-3 py-2 text-left hover:bg-subtle focus:bg-subtle focus:outline-none disabled:bg-transparent disabled:text-fg-muted"
        >
          {item.label}
        </button>
      ))}
      {shown.length < items.length && (
        <button
          type="button"
          role="menuitem"
          onClick={() => setExpanded(true)}
          className="block w-full border-t border-line px-3 py-2 text-left text-[13px] text-fg-muted hover:bg-subtle focus:bg-subtle focus:outline-none"
        >
          더보기
        </button>
      )}
    </div>,
    document.body,
  )
}
