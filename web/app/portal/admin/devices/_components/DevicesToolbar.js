'use client';

import { FiSearch } from 'react-icons/fi';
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

export default function DevicesToolbar({
  query,
  onQueryChange,
  statusFilter,
  statusOptions,
  onStatusChange,
  ownershipFilter,
  ownershipOptions,
  onOwnershipChange,
}) {
  return (
    <div className={styles.devicesToolbar}>
      <label className={styles.searchWrap}>
        <FiSearch className={styles.searchIcon} aria-hidden="true" />
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Search by label, type, MAC, codes, ID"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
      </label>

      <FilterChipGroup
        label="Status filter"
        value={statusFilter}
        options={statusOptions}
        onChange={onStatusChange}
      />
      <FilterChipGroup
        label="Ownership filter"
        value={ownershipFilter}
        options={ownershipOptions}
        onChange={onOwnershipChange}
      />
    </div>
  );
}
