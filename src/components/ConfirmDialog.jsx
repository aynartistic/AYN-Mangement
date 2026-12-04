import { AlertTriangle } from 'lucide-react';
import { useBusinessData } from '../context/BusinessDataContext';

export function ConfirmDialog() {
  const { confirmState, resolveConfirm } = useBusinessData();
  if (!confirmState) return null;

  const handleClose = (accepted) => {
    resolveConfirm(accepted);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 dark:bg-black/75 backdrop-blur-xs p-3 sm:p-4">
      <div
        className="bg-white dark:bg-[#181a15] border border-[#e4e5df] dark:border-[#2c3027] rounded-2xl max-w-md w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto p-5 sm:p-6 shadow-2xl animate-fade-up"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start gap-3 mb-4">
          {confirmState.danger && (
            <div className="w-9 h-9 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400" />
            </div>
          )}
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-[#222222] dark:text-[#f3f4f0]">
              {confirmState.title}
            </h3>
            <p className="text-sm text-neutral-600 dark:text-neutral-300 mt-1 leading-relaxed">
              {confirmState.message}
            </p>
          </div>
        </div>
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 mt-6">
          <button
            type="button"
            onClick={() => handleClose(false)}
            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm font-medium text-[#222222] dark:text-[#f3f4f0] bg-[#f3f4f0] dark:bg-[#22251e] rounded-lg hover:bg-neutral-200 dark:hover:bg-[#2c3027] transition-colors cursor-pointer"
          >
            {confirmState.cancelLabel || 'Cancel'}
          </button>
          <button
            type="button"
            onClick={() => handleClose(true)}
            className={`w-full sm:w-auto px-4 py-2.5 sm:py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              confirmState.danger
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-[#b7f000] text-[#222222] hover:bg-[#a5d900]'
            }`}
          >
            {confirmState.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}
