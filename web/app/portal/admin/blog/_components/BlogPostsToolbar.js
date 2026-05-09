'use client';

import Link from 'next/link';
import { FiPlus, FiSearch } from 'react-icons/fi';
import portalStyles from '../../../portal.module.css';

const STATUS_OPTIONS = [
  { value: 'all', label: 'All status' },
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
];

function FilterChipGroup({ label, value, options, onChange }) {
  return (
    <div className={portalStyles.filterChips} role="tablist" aria-label={label}>
      {options.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          aria-selected={value === item.value}
          className={`${portalStyles.filterChip} ${value === item.value ? portalStyles.filterChipActive : ''}`}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export default function BlogPostsToolbar({
  query,
  onQueryChange,
  statusFilter,
  onStatusChange,
  categoryFilter,
  onCategoryChange,
  categories,
}) {
  const categoryOptions = [
    { value: 'all', label: 'All categories' },
    ...categories.map((category) => ({
      value: category.slug,
      label: category.name,
    })),
  ];

  return (
    <div className={`${portalStyles.devicesToolbar} ${portalStyles.devicesToolbarSingleRow}`}>
      <label className={portalStyles.searchWrap}>
        <FiSearch className={portalStyles.searchIcon} aria-hidden="true" />
        <input
          type="search"
          className={portalStyles.searchInput}
          placeholder="Search by title, slug, excerpt"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
      </label>

      <FilterChipGroup
        label="Post status filter"
        value={statusFilter}
        options={STATUS_OPTIONS}
        onChange={onStatusChange}
      />

      <FilterChipGroup
        label="Post category filter"
        value={categoryFilter}
        options={categoryOptions}
        onChange={onCategoryChange}
      />

      <Link href="/portal/admin/blog/new" className={portalStyles.bsPrimaryBtn}>
        <FiPlus aria-hidden="true" />
        <span>New Post</span>
      </Link>
    </div>
  );
}
