'use client';

import { FiPlus, FiSearch } from 'react-icons/fi';
import styles from '../../../portal.module.css';

function FilterChipGroup({ label, value, options, onChange }) {
  return (
    <div className={styles.filterChips} role="tablist" aria-label={label}>
      {options.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          aria-selected={value === item.value}
          className={`${styles.filterChip} ${value === item.value ? styles.filterChipActive : ''}`}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export default function ScenesToolbar({
  query,
  onQueryChange,
  scopeFilter,
  scopeOptions,
  onScopeChange,
  statusFilter,
  statusOptions,
  onStatusChange,
  onCreateClick,
}) {
  return (
    <div className={styles.devicesToolbar}>
      <label className={styles.searchWrap}>
        <FiSearch className={styles.searchIcon} aria-hidden="true" />
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Search scenes by name or description"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
      </label>

      <FilterChipGroup
        label="Scope filter"
        value={scopeFilter}
        options={scopeOptions}
        onChange={onScopeChange}
      />

      <FilterChipGroup
        label="Status filter"
        value={statusFilter}
        options={statusOptions}
        onChange={onStatusChange}
      />

      <button type="button" className={styles.bsPrimaryBtn} onClick={onCreateClick}>
        <FiPlus aria-hidden="true" />
        <span>New Scene</span>
      </button>
    </div>
  );
}
