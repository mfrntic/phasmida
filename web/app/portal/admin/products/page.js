'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import Spinner from '../../components/Spinner';
import portalStyles from '../../portal.module.css';
import ProductsToolbar from './_components/ProductsToolbar';
import ProductsTable from './_components/ProductsTable';
import ProductsPagination from './_components/ProductsPagination';

const PAGE_SIZE = 20;

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function extractErrorMessage(payload, fallbackMessage) {
  if (!payload) return fallbackMessage;
  if (payload?.error?.message) return payload.error.message;
  if (payload?.message) return payload.message;
  return fallbackMessage;
}

export default function PortalAdminProductsPage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [productLines, setProductLines] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [productLineFilter, setProductLineFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(false);
  const [actionProductId, setActionProductId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const isAdmin = auth.user?.role === 'admin';

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set('limit', String(PAGE_SIZE));
    params.set('offset', String(offset));
    if (query.trim()) params.set('q', query.trim());
    if (categoryFilter !== 'all') params.set('category', categoryFilter);
    if (productLineFilter !== 'all') params.set('productLine', productLineFilter);
    return params.toString();
  }, [offset, query, categoryFilter, productLineFilter]);

  const loadProducts = useCallback(async () => {
    if (!isAdmin) return;

    setIsLoading(true);
    setError('');

    try {
      const response = await authedFetch(`/api/v1/admin/products?${queryString}`);
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setProducts([]);
        setTotal(0);
        setError(extractErrorMessage(payload, 'Failed to load products'));
        return;
      }

      setProducts(Array.isArray(payload?.data?.items) ? payload.data.items : []);
      setCategories(Array.isArray(payload?.data?.categories) ? payload.data.categories : []);
      setProductLines(Array.isArray(payload?.data?.productLines) ? payload.data.productLines : []);
      setTotal(Number(payload?.meta?.total || 0));
    } catch {
      setProducts([]);
      setTotal(0);
      setError('Failed to load products');
    } finally {
      setIsLoading(false);
    }
  }, [authedFetch, isAdmin, queryString]);

  useEffect(() => {
    if (!isAdmin) return;

    queueMicrotask(() => {
      void loadProducts();
    });
  }, [isAdmin, loadProducts]);

  const handleDelete = useCallback(async (productId) => {
    const confirmed = window.confirm('Delete this product? This action cannot be undone.');
    if (!confirmed) return;

    setActionProductId(productId);
    setError('');
    setNotice('');

    try {
      const response = await authedFetch(`/api/v1/admin/products/${productId}`, { method: 'DELETE' });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Action failed'));
        return;
      }

      setNotice('Product deleted');
      await loadProducts();
    } catch {
      setError('Action failed');
    } finally {
      setActionProductId(null);
    }
  }, [authedFetch, loadProducts]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;
  const hasPrev = offset > 0;
  const hasNext = offset + PAGE_SIZE < total;

  if (auth.isLoading) {
    return <Spinner />;
  }

  if (!isAdmin) {
    return <p className={portalStyles.message}>This section is available only for admin users.</p>;
  }

  function handleFilterChange(setter, value) {
    setter(value);
    setOffset(0);
  }

  return (
    <>
      <h2 className={portalStyles.heading}>Products Catalog CMS</h2>
      <p className={portalStyles.subheading}>Manage product catalog items for the public website.</p>

      <p className={portalStyles.sceneAdminBadge}>Admin only</p>

      <ProductsToolbar
        query={query}
        onQueryChange={(value) => handleFilterChange(setQuery, value)}
        categoryFilter={categoryFilter}
        onCategoryChange={(value) => handleFilterChange(setCategoryFilter, value)}
        productLineFilter={productLineFilter}
        onProductLineChange={(value) => handleFilterChange(setProductLineFilter, value)}
        categories={categories}
        productLines={productLines}
      />

      {error ? <p className={portalStyles.message}>{error}</p> : null}
      {notice ? <p className={portalStyles.message}>{notice}</p> : null}

      <ProductsTable
        products={products}
        isLoading={isLoading}
        actionProductId={actionProductId}
        onDelete={handleDelete}
      />

      <ProductsPagination
        currentPage={currentPage}
        totalPages={totalPages}
        total={total}
        hasPrev={hasPrev}
        hasNext={hasNext}
        isLoading={isLoading}
        onPrev={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))}
        onNext={() => setOffset((current) => (hasNext ? current + PAGE_SIZE : current))}
      />
    </>
  );
}