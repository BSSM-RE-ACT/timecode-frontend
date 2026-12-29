import { useEffect, useRef, type ReactNode } from 'react'
import { useLocation } from 'react-router'

/** 햄버거 버튼과 왼쪽에서 밀려 나오는 서랍. Esc·초점 가두기는 dialog 가 맡는다. */
export function MenuDrawer({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { key } = useLocation()

  // 메뉴를 누르거나 뒤로 가서 화면이 바뀌면 닫는다
  useEffect(() => dialog.current?.close(), [key])

  return (
    <>
      <button
        type="button"
        aria-label="메뉴 열기"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
        className="flex size-10 items-center justify-center rounded-md text-fg-secondary hover:bg-subtle hover:text-fg"
      >
        <MenuIcon />
      </button>
      <dialog
        ref={dialog}
        aria-label="메뉴"
        // 서랍 안은 아래 div 가 다 덮으므로 dialog 자신이 눌리면 바깥을 누른 것
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[260px] max-w-[85vw] -translate-x-full border-r border-line bg-canvas text-fg transition-all transition-discrete duration-200 backdrop:bg-fg/0 backdrop:transition-all backdrop:transition-discrete backdrop:duration-200 open:translate-x-0 open:backdrop:bg-fg/20 motion-reduce:transition-none starting:open:-translate-x-full starting:open:backdrop:bg-fg/0"
      >
        <div className="h-full overflow-y-auto">{children}</div>
      </dialog>
    </>
  )
}

function MenuIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden
    >
      <path d="M3 5.5h14M3 10h14M3 14.5h14" />
    </svg>
  )
}
