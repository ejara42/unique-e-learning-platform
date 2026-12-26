import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface PaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  className?: string;
}

export const Pagination: React.FC<PaginationProps> = ({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  className,
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / Math.max(1, pageSize)));
  if (totalPages <= 1 && totalItems <= pageSize) return null;

  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, safePage * pageSize);

  const getPageNumbers = (): Array<number | 'ellipsis-left' | 'ellipsis-right'> => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: Array<number | 'ellipsis-left' | 'ellipsis-right'> = [1];
    if (safePage > 3) pages.push('ellipsis-left');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let p = start; p <= end; p++) pages.push(p);
    if (safePage < totalPages - 2) pages.push('ellipsis-right');
    pages.push(totalPages);
    return pages;
  };

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border text-xs',
        className
      )}
    >
      <div className="text-muted-foreground font-medium tabular-nums">
        Showing <span className="font-bold text-foreground">{startItem}</span>–
        <span className="font-bold text-foreground">{endItem}</span> of{' '}
        <span className="font-bold text-foreground">{totalItems}</span>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          aria-label="Previous page"
          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border bg-card text-foreground font-semibold hover:bg-orange-50/80 dark:hover:bg-orange-500/15 hover:border-orange-500 dark:hover:border-orange-400 hover:text-orange-700 dark:hover:text-orange-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors duration-200"
        >
          <ChevronLeft size={14} />
          <span className="hidden sm:inline">Prev</span>
        </button>

        {getPageNumbers().map((entry) =>
          typeof entry === 'string' ? (
            <span key={entry} className="px-1.5 text-muted-foreground select-none">
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              onClick={() => onPageChange(entry)}
              aria-current={entry === safePage ? 'page' : undefined}
              className={cn(
                'w-8 h-8 rounded-lg border text-xs font-bold tabular-nums transition-colors duration-200 cursor-pointer',
                entry === safePage
                  ? 'bg-orange-600 dark:bg-orange-500 text-white border-orange-600 dark:border-orange-400 shadow-xs'
                  : 'bg-card text-foreground border-border hover:bg-orange-50/80 dark:hover:bg-orange-500/15 hover:border-orange-500 dark:hover:border-orange-400 hover:text-orange-700 dark:hover:text-orange-300'
              )}
            >
              {entry}
            </button>
          )
        )}

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          aria-label="Next page"
          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border bg-card text-foreground font-semibold hover:bg-orange-50/80 dark:hover:bg-orange-500/15 hover:border-orange-500 dark:hover:border-orange-400 hover:text-orange-700 dark:hover:text-orange-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors duration-200"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight size={14} />
        </button>
      </div>
    </nav>
  );
};
