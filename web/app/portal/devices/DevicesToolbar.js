'use client';

import { FiGrid, FiList, FiSearch } from 'react-icons/fi';
import styles from '../portal.module.css';

export default function DevicesToolbar({ filters, filter, onFilterChange, view, onViewChange, query, onQueryChange }) {
  return (
    <div className={styles.devicesToolbar}>
      <div className={styles.searchWrap}>
        <FiSearch aria-hidden="true" className={styles.searchIcon} />
        <input
          type="search"
          placeholder="Search by label, model or MAC…"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          className={styles.searchInput}
          aria-label="Search devices"
        />
      </div>

      <div className={styles.filterChips} role="tablist" aria-label="Filter by status">
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={filter === f.key}
            onClick={() => onFilterChange(f.key)}
            className={`${styles.filterChip} ${filter === f.key ? styles.filterChipActive : ''}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className={styles.viewToggle} role="group" aria-label="View mode">
        <button
          type="button"
          aria-pressed={view === 'grid'}
          className={`${styles.viewToggleButton} ${view === 'grid' ? styles.viewToggleActive : ''}`}
          onClick={() => onViewChange('grid')}
          title="Grid view"
        >
          <FiGrid aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-pressed={view === 'table'}
          className={`${styles.viewToggleButton} ${view === 'table' ? styles.viewToggleActive : ''}`}
          onClick={() => onViewChange('table')}
          title="Table view"
        >
          <FiList aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
