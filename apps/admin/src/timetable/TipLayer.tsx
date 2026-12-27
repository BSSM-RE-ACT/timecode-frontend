import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

type Tip = { text: string; x: number; top: number; bottom: number }

/** data-tip 이 붙은 요소의 툴팁. 칸이 수천 개라 칸마다 만들지 않고 화면에 하나만 둔다. */
export function TipLayer() {
  const [tip, setTip] = useState<Tip | null>(null)

  useEffect(() => {
    const show = (e: Event) => {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-tip]') : null
      if (!el?.dataset.tip) return setTip(null)
      const r = el.getBoundingClientRect()
      const x = Math.min(Math.max(r.left + r.width / 2, 130), window.innerWidth - 130)
      setTip({ text: el.dataset.tip, x, top: r.top, bottom: r.bottom })
    }
    const hide = () => setTip(null)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && hide()
    document.addEventListener('mouseover', show)
    document.addEventListener('focusin', show)
    document.addEventListener('dragstart', hide)
    document.addEventListener('click', hide, true)
    document.addEventListener('scroll', hide, true)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mouseover', show)
      document.removeEventListener('focusin', show)
      document.removeEventListener('dragstart', hide)
      document.removeEventListener('click', hide, true)
      document.removeEventListener('scroll', hide, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  if (!tip) return null
  const below = tip.bottom + 90 < window.innerHeight
  const [first, ...rest] = tip.text.split('\n')
  // 본문에는 글자 크기 zoom 이 걸려 좌표가 어긋나므로 body 에 바로 그린다
  return createPortal(
    <div
      role="tooltip"
      className="pointer-events-none fixed z-50 w-max max-w-[250px] -translate-x-1/2 rounded-md bg-fg px-2.5 py-2 text-xs leading-[1.5] text-white print:hidden"
      style={{
        left: tip.x,
        ...(below ? { top: tip.bottom + 4 } : { bottom: window.innerHeight - tip.top + 4 }),
      }}
    >
      <p className={rest.length ? 'text-fg-muted' : undefined}>{first}</p>
      {rest.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>,
    document.body,
  )
}
