import { useCallback, useEffect, useState } from 'react'

/** 결과 알림: 오른쪽 아래, 2.5초 뒤 사라진다 */
export function useToast() {
  const [toast, setToast] = useState<{ text: string } | null>(null)
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 2500)
    return () => clearTimeout(timer)
  }, [toast])
  const show = useCallback((text: string) => setToast({ text }), [])
  const node = (
    <div role="status" className="fixed right-6 bottom-6 z-50">
      {toast && (
        <p className="rounded-md bg-fg px-4 py-2.5 text-sm leading-[1.5] text-white">
          {toast.text}
        </p>
      )}
    </div>
  )
  return { show, node }
}
