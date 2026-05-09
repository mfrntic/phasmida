'use client';

import { useCallback, useEffect, useState } from 'react';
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

export default function PortalAdminBlogCreatePage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const router = useRouter();

  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const isAdmin = auth.user?.role === 'admin';

  const loadCategories = useCallback(async () => {
    if (!isAdmin) return;

    setIsLoading(true);
    setError('');

    try {
      const response = await authedFetch('/api/v1/admin/blog/posts?limit=1&offset=0');
      const payload = await parseJsonSafe(response);
      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Failed to load categories'));
        return;
      }
      const fetchedCategories = payload?.data?.categories;
      setCategories(Array.isArray(fetchedCategories) ? fetchedCategories : []);
    } catch {
      setError('Failed to load categories');
    } finally {
      setIsLoading(false);
    }
  }, [authedFetch, isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;

    queueMicrotask(() => {
      void loadCategories();
    });
  }, [isAdmin, loadCategories]);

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
    setIsSaving(true);
    setError('');
    setNotice('');

    try {
      const response = await authedFetch('/api/v1/admin/blog/posts', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Failed to create post'));
        return;
      }

      const createdId = payload?.data?.id;
      if (createdId) {
        router.push(`/portal/admin/blog/${createdId}`);
        return;
      }

      setNotice('Post created');
    } catch {
      setError('Failed to create post');
    } finally {
      setIsSaving(false);
    }
  }, [authedFetch, router]);

  if (auth.isLoading || isLoading) {
    return <Spinner />;
  }

  if (!isAdmin) {
    return <p className={portalStyles.message}>This section is available only for admin users.</p>;
  }

  if (categories.length === 0) {
    return <p className={portalStyles.message}>No categories available. Seed categories first.</p>;
  }

  return (
    <>
      <h2 className={portalStyles.heading}>Create Blog Post</h2>
      <p className={portalStyles.subheading}>Draft and publish new posts for the English locale.</p>
      <p className={portalStyles.sceneAdminBadge}>Admin only</p>

      <BlogEditorForm
        key={`create-${categories[0]?.slug || 'none'}`}
        mode="create"
        categories={categories}
        busy={isSaving}
        uploadBusy={isUploading}
        notice={notice}
        error={error}
        onSave={handleSave}
        onUploadImage={handleUploadImage}
      />
    </>
  );
}
