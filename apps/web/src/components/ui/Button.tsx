import { cn } from '@/lib/cn'
import type { ButtonHTMLAttributes } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'success' | 'danger' | 'warning' | 'ghost'
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon'

const base =
  'inline-flex items-center justify-center gap-2 font-semibold transition-[background-color,border-color,color,box-shadow,transform,filter] duration-150 ease-(--ease-out) motion-safe:active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer select-none rounded-[8px]'

const variants: Record<ButtonVariant, string> = {
  primary:   'bg-accent text-on-accent hover:bg-accent-hover shadow-sm',
  secondary: 'bg-surface-card text-ink-700 border border-border-default hover:border-border-strong hover:bg-surface-raised shadow-sm',
  success:   'bg-success text-on-accent hover:bg-success-strong shadow-sm',
  danger:    'bg-danger text-on-accent hover:bg-danger-strong shadow-sm',
  warning:   'bg-reward text-on-reward hover:brightness-95 shadow-sm',
  ghost:     'bg-transparent text-ink-600 hover:bg-surface-sunken hover:text-ink-900',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[13px]',
  // 44px on touch screens, 40px from sm up.
  md: 'h-11 sm:h-10 px-5 text-[14px]',
  lg: 'h-12 px-7 text-[15px]',
  icon: 'h-11 w-11 sm:h-10 sm:w-10 text-[14px]',
}

// `cn` only joins classes (no tailwind-merge), so a `className` cannot override a size's height
// or padding reliably: pick the size instead.

export function buttonClasses(
  { variant = 'primary', size = 'md', className }: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {},
): string {
  return cn(base, variants[variant], sizes[size], className)
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
}

export function Button({ variant, size, className, ...props }: ButtonProps) {
  return <button className={buttonClasses({ variant, size, className })} {...props} />
}
