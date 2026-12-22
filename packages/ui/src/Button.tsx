import type { ButtonHTMLAttributes } from 'react'
import { cn } from './cn'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'soft' | 'ghost'
  /** md 40px, sm 32px (Figma Button) */
  size?: 'md' | 'sm'
}

export function Button({ variant = 'primary', size = 'md', className, ...props }: Props) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition disabled:opacity-50',
        size === 'md' && 'h-10 px-4 text-sm',
        size === 'sm' && 'h-8 px-2.5 text-[13px] leading-[1.4]',
        variant === 'primary' && 'bg-brand-500 text-white hover:bg-brand-600',
        variant === 'secondary' && 'border border-line-strong text-fg hover:bg-subtle',
        variant === 'soft' && 'border border-brand-500 bg-brand-50 text-brand-600',
        variant === 'ghost' && 'text-fg-secondary hover:bg-subtle',
        className,
      )}
      {...props}
    />
  )
}
