import { ChevronLeft, ChevronRight } from 'lucide-react';

export function Pagination({ currentPage, totalItems, pageSize, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= pageSize) return null;

  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, currentPage * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-[#e4e5df] dark:border-[#2c3027] text-xs text-neutral-600 dark:text-neutral-400">
      <span className="tabular-nums">
        Showing {startItem}–{endItem} of {totalItems}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#e4e5df] dark:border-[#2c3027] bg-white dark:bg-[#22251e] text-[#222222] dark:text-[#f3f4f0] disabled:opacity-40 hover:bg-[#f3f4f0] dark:hover:bg-[#2c3027] transition-colors cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Prev
        </button>
        <span className="px-2 tabular-nums font-medium text-[#222222] dark:text-[#f3f4f0]">
          {currentPage} / {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage >= totalPages}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#e4e5df] dark:border-[#2c3027] bg-white dark:bg-[#22251e] text-[#222222] dark:text-[#f3f4f0] disabled:opacity-40 hover:bg-[#f3f4f0] dark:hover:bg-[#2c3027] transition-colors cursor-pointer disabled:cursor-not-allowed"
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
