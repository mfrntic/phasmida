'use client';

import styles from '../portal.module.css';

export default function ListPagination({
  currentPage,
  totalPages,
  total,
  itemLabel = 'items',
  hasPrev,
  hasNext,
  isLoading,
  onPrev,
  onNext,
}) {
  return (
    <div className={styles.paginationRow}>
      <span>
        Page {currentPage} / {totalPages} ({total} {itemLabel})
      </span>

      <div className={styles.rangeRow}>
        <button type="button" className={styles.rangeButton} onClick={onPrev} disabled={!hasPrev || isLoading}>
          Previous
        </button>
        <button type="button" className={styles.rangeButton} onClick={onNext} disabled={!hasNext || isLoading}>
          Next
        </button>
      </div>
    </div>
  );
}
