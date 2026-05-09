'use client';

import Link from 'next/link';
import { use, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import Spinner from '../../../components/Spinner';
import portalStyles from '../../../portal.module.css';
import BlogEditorForm from '../_components/BlogEditorForm';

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

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export default function PortalAdminBlogEditPage({ params }) {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const router = useRouter();
  const resolvedParams = use(params);

  const [post, setPost] = useState(null);
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const isAdmin = auth.user?.role === 'admin';
  const postId = resolvedParams?.id;

  const loadPost = useCallback(async () => {
    if (!isAdmin || !postId) return;

    setIsLoading(true);
    setError('');

    try {
      const [postResponse, listResponse] = await Promise.all([
        authedFetch(`/api/v1/admin/blog/posts/${postId}`),
        authedFetch('/api/v1/admin/blog/posts?limit=1&offset=0'),
      ]);

      const postPayload = await parseJsonSafe(postResponse);
      const listPayload = await parseJsonSafe(listResponse);

      if (!postResponse.ok) {
        setError(extractErrorMessage(postPayload, 'Failed to load post'));
        return;
      }

      if (!listResponse.ok) {
        setError(extractErrorMessage(listPayload, 'Failed to load categories'));
        return;
      }

      setPost(postPayload?.data || null);
      const fetchedCategories = listPayload?.data?.categories;
      setCategories(Array.isArray(fetchedCategories) ? fetchedCategories : []);
    } catch {
      setError('Failed to load post');
    } finally {
      setIsLoading(false);
    }
  }, [authedFetch, isAdmin, postId]);

  useEffect(() => {
    if (!isAdmin) return;

    queueMicrotask(() => {
      void loadPost();
    });
  }, [isAdmin, loadPost]);

  const handleUploadImage = useCallback(async (file) => {
    setIsUploading(true);
    setError('');

    try {
      const imageDataUrl = await fileToDataUrl(file);
      const response = await authedFetch('/api/v1/admin/blog/images', {
        method: 'POST',
        body: JSON.stringify({ image_data_url: imageDataUrl }),
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Image upload failed'));
        return null;
      }

      setNotice('Image uploaded');
      return payload?.data || null;
    } catch {
      setError('Image upload failed');
      return null;
    } finally {
      setIsUploading(false);
    }
  }, [authedFetch]);

  const handleSave = useCallback(async (data) => {
    if (!postId) return;

    setIsSaving(true);
    setError('');
    setNotice('');

    try {
      const response = await authedFetch(`/api/v1/admin/blog/posts/${postId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Failed to save changes'));
        return;
      }

      setPost(payload?.data || null);
      setNotice('Post updated');
    } catch {
      setError('Failed to save changes');
    } finally {
      setIsSaving(false);
    }
  }, [authedFetch, postId]);

  const handleDelete = useCallback(async () => {
    if (!postId) return;
    const confirmed = window.confirm('Delete this blog post? This action cannot be undone.');
    if (!confirmed) return;

    setIsSaving(true);
    setError('');

    try {
      const response = await authedFetch(`/api/v1/admin/blog/posts/${postId}`, { method: 'DELETE' });
      const payload = await parseJsonSafe(response);
      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Failed to delete post'));
        return;
      }

      router.push('/portal/admin/blog');
    } catch {
      setError('Failed to delete post');
    } finally {
      setIsSaving(false);
    }
  }, [authedFetch, postId, router]);

  if (auth.isLoading || isLoading) {
    return <Spinner />;
  }

  if (!isAdmin) {
    return <p className={portalStyles.message}>This section is available only for admin users.</p>;
  }

  if (!post) {
    return (
      <>
        <p className={portalStyles.message}>{error || 'Post not found.'}</p>
        <Link href="/portal/admin/blog" className={portalStyles.button}>
          Back to Blog CMS
        </Link>
      </>
    );
  }

  return (
    <>
      <h2 className={portalStyles.heading}>Edit Blog Post</h2>
      <p className={portalStyles.subheading}>Update draft/published state and content.</p>
      <p className={portalStyles.sceneAdminBadge}>Admin only</p>

      <BlogEditorForm
        key={`${post?.id || 'none'}-${categories[0]?.slug || 'none'}`}
        mode="edit"
        initialPost={post}
        categories={categories}
        busy={isSaving}
        uploadBusy={isUploading}
        notice={notice}
        error={error}
        onSave={handleSave}
        onDelete={handleDelete}
        onUploadImage={handleUploadImage}
      />
    </>
  );
}
