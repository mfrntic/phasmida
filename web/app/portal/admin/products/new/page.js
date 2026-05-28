'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import Spinner from '../../../components/Spinner';
import portalStyles from '../../../portal.module.css';
import ProductEditorForm from '../_components/ProductEditorForm';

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

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);

function validateImageFile(file) {
  if (!file) {
    return 'No image file selected';
  }

  const mimeType = String(file.type || '').toLowerCase();
  if (!SUPPORTED_IMAGE_TYPES.has(mimeType)) {
    return 'Unsupported image format. Use PNG, JPG, WEBP or GIF.';
  }

  if (typeof file.size === 'number' && file.size > MAX_IMAGE_BYTES) {
    return 'Image is too large (max 5MB)';
  }

  return null;
}

export default function PortalAdminProductCreatePage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const router = useRouter();

  const [categories, setCategories] = useState([]);
  const [productLines, setProductLines] = useState([]);
  const [skuOptions, setSkuOptions] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const isAdmin = auth.user?.role === 'admin';

  const loadMeta = useCallback(async () => {
    if (!isAdmin) return;

    setIsLoading(true);
    setError('');

    try {
      const response = await authedFetch('/api/v1/admin/products?limit=1&offset=0');
      const payload = await parseJsonSafe(response);
      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Failed to load product metadata'));
        return;
      }
      setCategories(Array.isArray(payload?.data?.categories) ? payload.data.categories : []);
      setProductLines(Array.isArray(payload?.data?.productLines) ? payload.data.productLines : []);
      setSkuOptions(
        Array.isArray(payload?.data?.compatibleSkuOptions)
          ? payload.data.compatibleSkuOptions
          : (Array.isArray(payload?.data?.skus) ? payload.data.skus : [])
      );
    } catch {
      setError('Failed to load product metadata');
    } finally {
      setIsLoading(false);
    }
  }, [authedFetch, isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;

    queueMicrotask(() => {
      void loadMeta();
    });
  }, [isAdmin, loadMeta]);

  const handleUploadImage = useCallback(async (file) => {
    setIsUploading(true);
    setError('');
    setNotice('');

    try {
      const validationMessage = validateImageFile(file);
      if (validationMessage) {
        setError(validationMessage);
        return null;
      }

      const imageDataUrl = await fileToDataUrl(file);
      const response = await authedFetch('/api/v1/admin/products/images', {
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
      const response = await authedFetch('/api/v1/admin/products', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Failed to create product'));
        return false;
      }

      const createdId = payload?.data?.id;
      if (createdId) {
        router.push(`/portal/admin/products/${createdId}`);
        return true;
      }

      setNotice('Product created');
      return true;
    } catch {
      setError('Failed to create product');
      return false;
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

  return (
    <>
      <h2 className={portalStyles.heading}>Create Product</h2>
      <p className={portalStyles.subheading}>Add a new product catalog item for the English locale.</p>
      <p className={portalStyles.sceneAdminBadge}>Admin only</p>

      <ProductEditorForm
        key={`create-${categories[0] || 'none'}-${productLines[0] || 'none'}`}
        mode="create"
        categories={categories}
        productLines={productLines}
        skuOptions={skuOptions}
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