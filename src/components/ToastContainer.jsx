import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useBusinessData } from '../context/BusinessDataContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useBusinessData();

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-lg border shadow-sm transition-all ${
            toast.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/90 border-red-200 dark:border-red-900/70 text-red-900 dark:text-red-200'
              : toast.type === 'info'
                ? 'bg-white dark:bg-[#181a15] border-[#e4e5df] dark:border-[#2c3027] text-[#222222] dark:text-[#f3f4f0]'
                : 'bg-[#222222] dark:bg-[#1e211a] border-[#222222] dark:border-[#2c3027] text-white'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          ) : toast.type === 'info' ? (
            <Info className="w-4 h-4 text-[#222222] dark:text-[#b7f000] shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#b7f000] shrink-0 mt-0.5" />
          )}
          <span className="text-sm flex-1 leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            className="opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
