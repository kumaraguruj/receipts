import type { ComponentPropsWithRef, ReactNode } from 'react';
import { INPUT, INPUT_INVALID, LABEL } from './classes';

interface FieldProps extends ComponentPropsWithRef<'input'> {
  id: string;
  label: string;
  /** Marks the label with a star. The form does its own checks. */
  mandatory?: boolean;
  /** Small text or control at the right of the label. */
  aside?: ReactNode;
  error?: string;
}

export function Field({ id, label, mandatory, aside, error, className = '', ...input }: FieldProps) {
  const labelEl = (
    <label htmlFor={id} className={aside ? LABEL : `${LABEL} mb-1`}>
      {label}
      {mandatory && <span className="text-red-600"> *</span>}
    </label>
  );
  return (
    <div>
      {aside ? (
        <div className="flex items-center justify-between mb-1">
          {labelEl}
          {aside}
        </div>
      ) : (
        labelEl
      )}
      <input
        id={id}
        className={`${error ? INPUT_INVALID : INPUT} ${className}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        {...input}
      />
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-red-600 font-medium" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export const Hint = ({ children }: { children: ReactNode }) => <span className="text-[11px] text-slate-400">{children}</span>;
