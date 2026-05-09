'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import Spinner from '../../components/Spinner';
import portalStyles from '../../portal.module.css';
import BlogPostsToolbar from './_components/BlogPostsToolbar';
import BlogPostsTable from './_components/BlogPostsTable';
import BlogPostsPagination from './_components/BlogPostsPagination';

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

export default function PortalAdminBlogPage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();

  const [posts, setPosts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(false);
  const [actionPostId, setActionPostId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const isAdmin = auth.user?.role === 'admin';

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set('limit', String(PAGE_SIZE));
    params.set('offset', String(offset));
    if (query.trim()) params.set('q', query.trim());
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (categoryFilter !== 'all') params.set('category', categoryFilter);
    return params.toString();
  }, [offset, query, statusFilter, categoryFilter]);

  const loadPosts = useCallback(async () => {
    if (!isAdmin) return;

    setIsLoading(true);
    setError('');

    try {
      const response = await authedFetch(`/api/v1/admin/blog/posts?${queryString}`);
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setPosts([]);
        setTotal(0);
        setError(extractErrorMessage(payload, 'Failed to load blog posts'));
        return;
      }

      setPosts(Array.isArray(payload?.data?.items) ? payload.data.items : []);
      setCategories(Array.isArray(payload?.data?.categories) ? payload.data.categories : []);
      setTotal(Number(payload?.meta?.total || 0));
    } catch {
      setPosts([]);
      setTotal(0);
      setError('Failed to load blog posts');
    } finally {
      setIsLoading(false);
    }
  }, [authedFetch, isAdmin, queryString]);

  useEffect(() => {
    if (!isAdmin) return;

    queueMicrotask(() => {
      void loadPosts();
    });
  }, [isAdmin, loadPosts]);

  const runAction = useCallback(async (postId, endpoint, method, successMessage) => {
    setActionPostId(postId);
    setError('');
    setNotice('');

    try {
      const response = await authedFetch(`/api/v1/admin/blog${endpoint}`, { method });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Action failed'));
        return;
      }

      setNotice(successMessage);
      await loadPosts();
    } catch {
      setError('Action failed');
    } finally {
      setActionPostId(null);
    }
  }, [authedFetch, loadPosts]);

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
      <h2 className={portalStyles.heading}>Blog CMS</h2>
      <p className={portalStyles.subheading}>Manage blog posts for the public website.</p>

      <p className={portalStyles.sceneAdminBadge}>Admin only</p>

      <BlogPostsToolbar
        query={query}
        onQueryChange={(value) => handleFilterChange(setQuery, value)}
        statusFilter={statusFilter}
        onStatusChange={(value) => handleFilterChange(setStatusFilter, value)}
        categoryFilter={categoryFilter}
        onCategoryChange={(value) => handleFilterChange(setCategoryFilter, value)}
        categories={categories}
      />

      {error ? <p className={portalStyles.message}>{error}</p> : null}
      {notice ? <p className={portalStyles.message}>{notice}</p> : null}

      <BlogPostsTable
        posts={posts}
        isLoading={isLoading}
        actionPostId={actionPostId}
        onAction={runAction}
      />

      <BlogPostsPagination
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
