'use client';

import Link from 'next/link';
import { use, useCallback, useEffect, useState } from 'react';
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

export default function PortalAdminProductEditPage({ params }) {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const router = useRouter();
  const resolvedParams = use(params);

  const [product, setProduct] = useState(null);
  const [categories, setCategories] = useState([]);
  const [productLines, setProductLines] = useState([]);
  const [skuOptions, setSkuOptions] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const isAdmin = auth.user?.role === 'admin';
  const productId = resolvedParams?.id;

  const loadProduct = useCallback(async () => {
    if (!isAdmin || !productId) return;

    setIsLoading(true);
    setError('');

    try {
      const [productResponse, listResponse] = await Promise.all([
        authedFetch(`/api/v1/admin/products/${productId}`),
        authedFetch('/api/v1/admin/products?limit=1&offset=0'),
      ]);

      const productPayload = await parseJsonSafe(productResponse);
      const listPayload = await parseJsonSafe(listResponse);

      if (!productResponse.ok) {
        setError(extractErrorMessage(productPayload, 'Failed to load product'));
        return;
      }

      if (!listResponse.ok) {
        setError(extractErrorMessage(listPayload, 'Failed to load metadata'));
        return;
      }

      setProduct(productPayload?.data || null);
      setCategories(Array.isArray(listPayload?.data?.categories) ? listPayload.data.categories : []);
      setProductLines(Array.isArray(listPayload?.data?.productLines) ? listPayload.data.productLines : []);
      setSkuOptions(
        Array.isArray(listPayload?.data?.compatibleSkuOptions)
          ? listPayload.data.compatibleSkuOptions
          : (Array.isArray(listPayload?.data?.skus) ? listPayload.data.skus : [])
      );
    } catch {
      setError('Failed to load product');
    } finally {
      setIsLoading(false);
    }
  }, [authedFetch, isAdmin, productId]);

  useEffect(() => {
    if (!isAdmin) return;

    queueMicrotask(() => {
      void loadProduct();
    });
  }, [isAdmin, loadProduct]);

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
    if (!productId) return false;

    setIsSaving(true);
    setError('');
    setNotice('');

    try {
      const response = await authedFetch(`/api/v1/admin/products/${productId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Failed to save changes'));
        return false;
      }

      setProduct(payload?.data || null);
      setNotice('Product updated');
      return true;
    } catch {
      setError('Failed to save changes');
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [authedFetch, productId]);

  const handleDelete = useCallback(async () => {
    if (!productId) return;
    const confirmed = window.confirm('Delete this product? This action cannot be undone.');
    if (!confirmed) return;

    setIsSaving(true);
    setError('');

    try {
      const response = await authedFetch(`/api/v1/admin/products/${productId}`, { method: 'DELETE' });
      const payload = await parseJsonSafe(response);
      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Failed to delete product'));
        return;
      }

      router.push('/portal/admin/products');
    } catch {
      setError('Failed to delete product');
    } finally {
      setIsSaving(false);
    }
  }, [authedFetch, productId, router]);

  if (auth.isLoading || isLoading) {
    return <Spinner />;
  }

  if (!isAdmin) {
    return <p className={portalStyles.message}>This section is available only for admin users.</p>;
  }

  if (!product) {
    return (
      <>
        <p className={portalStyles.message}>{error || 'Product not found.'}</p>
        <Link href="/portal/admin/products" className={portalStyles.button}>
          Back to Products CMS
        </Link>
      </>
    );
  }

  return (
    <>
      <h2 className={portalStyles.heading}>Edit Product</h2>
      <p className={portalStyles.subheading}>Update product details and catalog visibility.</p>
      <p className={portalStyles.sceneAdminBadge}>Admin only</p>

      <ProductEditorForm
        key={`${product?.id || 'none'}-${categories[0] || 'none'}-${productLines[0] || 'none'}`}
        mode="edit"
        initialProduct={product}
        categories={categories}
        productLines={productLines}
        skuOptions={skuOptions}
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