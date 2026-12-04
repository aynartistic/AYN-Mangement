import { useEffect } from 'react';
import { X } from 'lucide-react';

const MAX_WIDTH_CLASSES = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
};

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'lg',
  onSubmit,
  footer,
  children,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const content = (
    <>
      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
        {children}
      </div>
      {footer && (
        <div className="shrink-0 px-4 sm:px-6 py-3.5 border-t border-[#e4e5df] dark:border-[#2c3027] bg-[#fafaf8] dark:bg-[#141612] flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          {footer}
        </div>
      )}
    </>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 dark:bg-black/75 backdrop-blur-xs p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${MAX_WIDTH_CLASSES[maxWidth] || MAX_WIDTH_CLASSES.lg} bg-white dark:bg-[#181a15] text-[#222222] dark:text-[#f3f4f0] border border-[#e4e5df] dark:border-[#2c3027] rounded-2xl flex flex-col max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2.5rem)] overflow-hidden shadow-2xl animate-fade-up`}
      >
        <div className="shrink-0 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e4e5df] dark:border-[#2c3027] flex items-start justify-between gap-3 bg-white dark:bg-[#181a15]">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-base sm:text-lg text-[#222222] dark:text-[#f3f4f0] leading-snug">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 -mr-1.5 text-neutral-400 hover:text-[#222222] dark:hover:text-[#f3f4f0] hover:bg-[#f3f4f0] dark:hover:bg-[#22251e] rounded-lg cursor-pointer shrink-0 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {onSubmit ? (
          <form onSubmit={onSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {content}
          </form>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{content}</div>
        )}
      </div>
    </div>
  );
}
