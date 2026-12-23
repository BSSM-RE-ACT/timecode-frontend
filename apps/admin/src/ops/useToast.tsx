import { useCallback, useEffect, useState } from 'react'
import { cn } from '@timecode/ui'

/** 결과만 알리는 토스트. 오른쪽 아래에 하나만, 2.5초 뒤 사라진다. */
export function useToast() {
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null)
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 2500)
    return () => clearTimeout(timer)
  }, [toast])

  const show = useCallback((text: string, ok = true) => setToast({ text, ok }), [])
  const node = (
    <div role="status" className="fixed right-6 bottom-6 z-50">
      {toast && (
        <p className="flex items-center gap-2 rounded-md bg-fg px-4 py-2.5 text-sm text-white shadow-lg">
          <span
            aria-hidden
            className={cn('size-1.5 rounded-full', toast.ok ? 'bg-success-fg' : 'bg-cancel-fg')}
          />
          {toast.text}
        </p>
      )}
    </div>
  )
  return [node, show] as const
}
