import { buttonClasses } from '@/components/ui';

// The red line above a form, read out by screen readers as soon as it appears.
export function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="mb-5 rounded-[6px] border border-danger/30 bg-danger-soft p-3.5 text-caption font-medium text-danger">
      {message}
    </div>
  );
}

// A neutral note above a form (guest progress coming along, password changed).
export function FormNote({ children }: { children: React.ReactNode }) {
  return <p className="mb-5 rounded-[6px] bg-accent-soft p-3.5 text-caption font-medium text-accent">{children}</p>;
}

// A refused form puts the focus on the first field to fix: its message is read out and the typing
// goes on there. `errors` is in the order of the fields.
export function focusFirstError(form: HTMLFormElement, errors: Record<string, string>) {
  const name = Object.keys(errors).find((field) => errors[field]);
  if (name) form.querySelector<HTMLInputElement>(`[name="${name}"]`)?.focus();
}

export const submitClasses = buttonClasses({ size: 'lg', className: 'mt-2 w-full' });

// When the page's main way in is another button (see ArrivalEntry).
export const quietSubmitClasses = buttonClasses({ variant: 'secondary', size: 'lg', className: 'mt-2 w-full' });
