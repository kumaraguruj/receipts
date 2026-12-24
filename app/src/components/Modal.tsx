import { useEffect, useRef, type ReactNode } from 'react';

interface ModalProps {
  id: string;
  label: string;
  onClose: () => void;
  overlay?: string;
  panel: string;
  children: ReactNode;
}

export function Modal({ id, label, onClose, overlay = 'bg-slate-900/60', panel, children }: ModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const opener = document.activeElement;
    if (!ref.current?.contains(opener)) ref.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div id={id} className={`fixed inset-0 z-50 ${overlay} backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto`}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={`bg-white border border-slate-200 w-full p-4 sm:p-5 shadow-xl space-y-4 my-auto focus:outline-none ${panel}`}
      >
        {children}
      </div>
    </div>
  );
}
