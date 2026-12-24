import { useStore, type ToastType } from '../../state/store';

const COLORS: Record<ToastType, string> = {
  error: 'bg-red-700 text-white border-red-800',
  info: 'bg-slate-900 text-white border-slate-800',
  success: 'bg-emerald-700 text-white border-emerald-800',
};

export function Toasts() {
  const toasts = useStore(s => s.toasts);
  return (
    <div
      id="toast-container"
      role="status"
      className="toasts fixed left-3 right-3 sm:left-auto sm:right-4 z-50 pointer-events-none flex flex-col items-stretch sm:items-end gap-2"
    >
      {toasts.map(t => (
        <div key={t.id} className={`toast pointer-events-auto px-4 py-2.5 rounded-xl border shadow-lg text-xs sm:text-sm font-semibold ${COLORS[t.type]}`}>
          {t.message}
        </div>
      ))}
    </div>
  );
}
