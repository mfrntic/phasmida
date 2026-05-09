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

export default function UsersToolbar({
  query,
  onQueryChange,
  roleFilter,
  roleOptions,
  onRoleChange,
  statusFilter,
  statusOptions,
  onStatusChange,
  verifyFilter,
  verifyOptions,
  onVerifyChange,
  onCreateUser,
}) {
  return (
    <div className={styles.devicesToolbar}>
      <label className={styles.searchWrap}>
        <FiSearch className={styles.searchIcon} aria-hidden="true" />
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Search by email"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
      </label>

      <FilterChipGroup
        label="Role filter"
        value={roleFilter}
        options={roleOptions}
        onChange={onRoleChange}
      />
      <FilterChipGroup
        label="Status filter"
        value={statusFilter}
        options={statusOptions}
        onChange={onStatusChange}
      />
      <FilterChipGroup
        label="Verification filter"
        value={verifyFilter}
        options={verifyOptions}
        onChange={onVerifyChange}
      />

      <button
        type="button"
        className={styles.bsPrimaryBtn}
        onClick={onCreateUser}
      >
        <FiPlus aria-hidden="true" />
        Add user
      </button>
    </div>
  );
}
