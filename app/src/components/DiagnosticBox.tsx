import type { ToastType } from '../state/store';

const TONES: Record<ToastType, string> = {
  error: 'bg-red-50 text-red-800 border-red-200',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  info: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function DiagnosticBox({ id, message, type }: { id: string; message: string; type: ToastType }) {
  return (
    <div id={id} role="status" className={`p-2.5 rounded-lg font-mono text-[11px] leading-relaxed break-words border ${TONES[type]}`}>
      {message}
    </div>
  );
}
