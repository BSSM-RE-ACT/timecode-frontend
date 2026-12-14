import type { ButtonHTMLAttributes } from 'react'
import { cn } from './cn'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'soft' | 'ghost'
}

export function Button({ variant = 'primary', className, ...props }: Props) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center rounded-md px-4 py-2 text-sm font-medium transition disabled:opacity-50',
        variant === 'primary' && 'bg-brand-500 text-text-on-brand hover:bg-brand-600',
        variant === 'secondary' && 'border border-border-strong bg-bg-surface text-text-primary',
        variant === 'soft' && 'border border-brand-500 bg-brand-50 text-brand-600',
        variant === 'ghost' && 'text-text-secondary hover:bg-bg-subtle',
        className,
      )}
      {...props}
    />
  )
}
