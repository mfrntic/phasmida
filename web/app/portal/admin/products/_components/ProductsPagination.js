'use client';

import portalStyles from '../../../portal.module.css';

export default function ProductsPagination({
  currentPage,
  totalPages,
  total,
  hasPrev,
  hasNext,
  isLoading,
  onPrev,
  onNext,
}) {
  return (
    <div className={portalStyles.paginationRow}>
      <span>
        Page {currentPage} / {totalPages} ({total} products)
      </span>

      <div className={portalStyles.rangeRow}>
        <button
          type="button"
          className={portalStyles.rangeButton}
          onClick={onPrev}
          disabled={!hasPrev || isLoading}
        >
          Previous
        </button>
        <button
          type="button"
          className={portalStyles.rangeButton}
          onClick={onNext}
          disabled={!hasNext || isLoading}
        >
          Next
        </button>
      </div>
    </div>
  );
}