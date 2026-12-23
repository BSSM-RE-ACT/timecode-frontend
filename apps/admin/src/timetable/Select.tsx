import type { SelectHTMLAttributes } from 'react'

export function Select({ className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`h-8 rounded-md border border-line-strong bg-canvas px-2 text-[13px] font-medium text-fg ${className}`}
      {...props}
    />
  )
}
