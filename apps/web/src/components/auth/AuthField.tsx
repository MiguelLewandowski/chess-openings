'use client';

import { useId } from 'react';
import { cn } from '@/lib/cn';

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id' | 'className' | 'name' | 'autoComplete'>;

// A labelled form field. The label is tied to the input (clicking it focuses the field, a screen
// reader announces it) and the field's error is linked by aria-describedby, so it is read out
// when the field gets focus.
export function AuthField({
  label,
  name,
  autoComplete,
  error,
  ...input
}: InputProps & { label: string; name: string; autoComplete: string; error?: string }) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div>
      <label htmlFor={id} className="block text-[13px] font-semibold text-ink-700 mb-1.5">
        {label}
      </label>
      <input
        id={id}
        name={name}
        autoComplete={autoComplete}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          'w-full bg-surface-app border rounded-[8px] px-4 h-10 text-[14px] text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-[background-color,border-color,box-shadow] duration-150',
          error ? 'border-danger' : 'border-border-default',
        )}
        {...input}
      />
      {error && (
        <p id={errorId} className="mt-1 text-[12px] text-danger font-medium">
          {error}
        </p>
      )}
    </div>
  );
}
