import { useSyncExternalStore } from 'react'

type Snack = { id: number; message: string; action?: { label: string; run: () => void } }

const SHOW_MS = 5000
let current: Snack | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let seq = 0
const listeners = new Set<() => void>()

function set(next: Snack | null) {
  current = next
  listeners.forEach((fn) => fn())
}

/** 오른쪽 아래 알림. 한 번에 하나만 5초 동안 띄운다. */
export function showSnackbar(message: string, action?: Snack['action']) {
  clearTimeout(timer)
  set({ id: ++seq, message, action })
  timer = setTimeout(hideSnackbar, SHOW_MS)
}

export function hideSnackbar() {
  clearTimeout(timer)
  set(null)
}

export const useSnackbar = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => current,
  )
