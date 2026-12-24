import { cn } from '@/lib/cn'
import type { ButtonHTMLAttributes } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'success' | 'danger' | 'warning' | 'ghost'
export type ButtonSize = 'sm' | 'md' | 'lg' | 'name' | 'icon'

// Identity 6: Garamond semibold, the leather green with a pressed-in edge for the main action, a
// ruled outline on paper for the secondary one. 6px corners, like every control.
const base =
  'inline-flex items-center justify-center gap-2 font-body font-semibold tracking-[0.01em] transition-[background-color,border-color,color,box-shadow,transform,filter] duration-150 ease-(--ease-out) motion-safe:active:translate-y-px disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer select-none rounded-[6px]'

const variants: Record<ButtonVariant, string> = {
  primary:   'bg-act text-on-act hover:bg-act-hover shadow-(--shadow-button)',
  secondary: 'bg-transparent text-ink-900 shadow-[inset_0_0_0_1px_var(--color-border-strong)] hover:bg-surface-raised hover:shadow-[inset_0_0_0_1px_var(--color-ink-600)]',
  success:   'bg-success text-on-accent hover:bg-success-strong shadow-(--shadow-button)',
  danger:    'bg-danger text-on-accent hover:bg-danger-strong shadow-(--shadow-button)',
  warning:   'bg-reward text-on-reward hover:brightness-95 shadow-(--shadow-button)',
  ghost:     'bg-transparent text-ink-600 hover:bg-surface-sunken hover:text-ink-900',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-caption',
  // 44px on touch screens, 42px from sm up.
  md: 'h-11 sm:h-[42px] px-5 text-caption',
  lg: 'h-12 px-6 text-body',
  // As tall as lg, and taller when the name of a lesson takes two lines on a phone.
  name: 'min-h-12 px-6 py-2 text-body text-center leading-tight text-balance',
  icon: 'h-11 w-11 sm:h-10 sm:w-10 text-caption',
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
