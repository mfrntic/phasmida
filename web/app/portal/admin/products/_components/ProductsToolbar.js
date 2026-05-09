'use client';

import Link from 'next/link';
import { FiPlus, FiSearch } from 'react-icons/fi';
import portalStyles from '../../../portal.module.css';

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

export default function ProductsToolbar({
  query,
  onQueryChange,
  categoryFilter,
  onCategoryChange,
  productLineFilter,
  onProductLineChange,
  categories,
  productLines,
}) {
  const categoryOptions = [
    { value: 'all', label: 'All categories' },
    ...categories.map((category) => ({
      value: category,
      label: category,
    })),
  ];

  const productLineOptions = [
    { value: 'all', label: 'All product lines' },
    ...productLines.map((productLine) => ({
      value: productLine,
      label: productLine,
    })),
  ];

  return (
    <div className={`${portalStyles.devicesToolbar} ${portalStyles.devicesToolbarSingleRow}`}>
      <label className={portalStyles.searchWrap}>
        <FiSearch className={portalStyles.searchIcon} aria-hidden="true" />
        <input
          type="search"
          className={portalStyles.searchInput}
          placeholder="Search by name, SKU, description"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
      </label>

      <FilterChipGroup
        label="Product category filter"
        value={categoryFilter}
        options={categoryOptions}
        onChange={onCategoryChange}
      />

      <FilterChipGroup
        label="Product line filter"
        value={productLineFilter}
        options={productLineOptions}
        onChange={onProductLineChange}
      />

      <Link href="/portal/admin/products/new" className={portalStyles.bsPrimaryBtn}>
        <FiPlus aria-hidden="true" />
        <span>New Product</span>
      </Link>
    </div>
  );
}