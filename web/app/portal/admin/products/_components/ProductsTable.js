'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { FiEdit2, FiMoreHorizontal, FiTrash2 } from 'react-icons/fi';
import portalStyles from '../../../portal.module.css';
import Spinner from '@/app/portal/components/Spinner';

function formatDateTime(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('hr-HR');
}

function formatPrice(value, currency) {
  if (!Number.isFinite(Number(value))) return '-';
  try {
    return new Intl.NumberFormat('hr-HR', {
      style: 'currency',
      currency: String(currency || 'EUR'),
      maximumFractionDigits: 2,
    }).format(Number(value));
  } catch {
    return `${value} ${currency || ''}`.trim();
  }
}

function getProductStatus(product) {
  const isAvailable = Boolean(product?.available);
  const isWaitlist = Boolean(product?.waitlistOnly);

  if (!isAvailable && !isWaitlist) {
    return { label: 'unavailable', badgeClass: portalStyles.offline };
  }

  if (isWaitlist) {
    return { label: 'waiting list', badgeClass: portalStyles.waitlist };
  }

  return { label: 'available', badgeClass: portalStyles.online };
}

export default function ProductsTable({ products, isLoading, actionProductId, onDelete }) {
  const [openMenuId, setOpenMenuId] = useState(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const menuRef = useRef(null);
  const triggerRefs = useRef(new Map());

  useEffect(() => {
    if (!openMenuId) {
      return undefined;
    }

    function handlePointerDown(event) {
      const triggerElement = triggerRefs.current.get(openMenuId);
      if (menuRef.current?.contains(event.target) || triggerElement?.contains(event.target)) {
        return;
      }
      setOpenMenuId(null);
    }

    function handleEscape(event) {
      if (event.key === 'Escape') {
        setOpenMenuId(null);
      }
    }

    function handleViewportChange() {
      setOpenMenuId(null);
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [openMenuId]);

  function setTriggerRef(productId, element) {
    if (!element) {
      triggerRefs.current.delete(productId);
      return;
    }
    triggerRefs.current.set(productId, element);
  }

  function toggleActionMenu(productId) {
    if (openMenuId === productId) {
      setOpenMenuId(null);
      return;
    }

    const triggerElement = triggerRefs.current.get(productId);
    if (!triggerElement) {
      return;
    }

    const rect = triggerElement.getBoundingClientRect();
    const menuWidth = 220;
    const viewportPadding = 8;
    const left = Math.max(
      viewportPadding,
      Math.min(window.innerWidth - menuWidth - viewportPadding, rect.right - menuWidth),
    );

    setMenuPosition({
      top: rect.bottom + 6,
      left,
    });
    setOpenMenuId(productId);
  }

  const menuProduct = openMenuId ? products.find((product) => product.id === openMenuId) : null;
  const menuIsBusy = menuProduct ? actionProductId === menuProduct.id : false;

  return (
    <div className={portalStyles.tableWrap}>
      <table className={portalStyles.table}>
        <thead>
          <tr>
            <th>Name</th>
            <th>SKU</th>
            <th>Category</th>
            <th>Price</th>
            <th>Status</th>
            <th>Updated</th>
            <th className={portalStyles.tableActionsHeader}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {isLoading ? (
            <tr>
              <td colSpan={7}><Spinner /> Loading products...</td>
            </tr>
          ) : null}

          {!isLoading && products.length === 0 ? (
            <tr>
              <td colSpan={7}>No products found.</td>
            </tr>
          ) : null}

          {!isLoading
            ? products.map((product) => (
                <tr key={product.id}>
                  <td>{product.name}</td>
                  <td>{product.sku}</td>
                  <td>{product.category}</td>
                  <td>{formatPrice(product.price, product.currency)}</td>
                  <td>
                    {(() => {
                      const status = getProductStatus(product);
                      return <span className={`${portalStyles.badge} ${status.badgeClass}`}>{status.label}</span>;
                    })()}
                  </td>
                  <td>{formatDateTime(product.updatedAt)}</td>
                  <td className={portalStyles.tableActionsCell}>
                    <button
                      type="button"
                      className={portalStyles.actionMenuTriggerPlain}
                      aria-label="Open actions menu"
                      aria-expanded={openMenuId === product.id}
                      onClick={() => toggleActionMenu(product.id)}
                      ref={(element) => setTriggerRef(product.id, element)}
                    >
                      <FiMoreHorizontal aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))
            : null}
        </tbody>
      </table>

      {menuProduct ? (
        <div
          ref={menuRef}
          className={portalStyles.actionMenuDropdownFloating}
          style={{ top: `${menuPosition.top}px`, left: `${menuPosition.left}px` }}
        >
          <Link
            href={`/portal/admin/products/${menuProduct.id}`}
            className={portalStyles.actionMenuItem}
            onClick={() => setOpenMenuId(null)}
          >
            <FiEdit2 className={portalStyles.actionMenuItemIcon} aria-hidden="true" />
            Edit product
          </Link>

          <div className={portalStyles.actionMenuDivider} role="separator" />

          <button
            type="button"
            className={`${portalStyles.actionMenuItem} ${portalStyles.actionMenuItemDanger}`}
            disabled={menuIsBusy}
            onClick={() => {
              setOpenMenuId(null);
              onDelete(menuProduct.id);
            }}
          >
            <FiTrash2 className={portalStyles.actionMenuItemIcon} aria-hidden="true" />
            Delete product
          </button>
        </div>
      ) : null}
    </div>
  );
}