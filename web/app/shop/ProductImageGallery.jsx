'use client';

import { useMemo, useState } from 'react';

function extractImageUrl(value) {
  if (typeof value === 'string') {
    return value;
  }

  if (!value || typeof value !== 'object') {
    return null;
  }

  if (typeof value.url === 'string') {
    return value.url;
  }

  if (typeof value.src === 'string') {
    return value.src;
  }

  if (typeof value.image === 'string') {
    return value.image;
  }

  return null;
}

function resolveImages(images) {
  if (!Array.isArray(images)) {
    return [];
  }

  const normalized = images
    .map((value) => extractImageUrl(value))
    .filter(Boolean);

  return Array.from(new Set(normalized));
}

export default function ProductImageGallery({ images, productName }) {
  const productImages = useMemo(() => resolveImages(images), [images]);
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  if (productImages.length === 0) {
    return null;
  }

  const hasMultipleImages = productImages.length > 1;
  const normalizedImageIndex = activeImageIndex >= productImages.length ? 0 : activeImageIndex;
  const activeImage = productImages[normalizedImageIndex];

  return (
    <div style={{ borderRadius: '18px', overflow: 'hidden', background: '#fff', border: '1px solid rgba(31,31,26,0.08)' }}>
      <div
        style={{
          aspectRatio: '1 / 1',
          backgroundImage: `url(${activeImage})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundColor: '#f3efe7',
        }}
        role="img"
        aria-label={`${productName} image ${normalizedImageIndex + 1} of ${productImages.length}`}
      />

      {hasMultipleImages && (
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', padding: '12px' }}>
          {productImages.map((imgUrl, index) => {
            const isActive = index === normalizedImageIndex;
            return (
              <button
                key={`thumb-${index}`}
                type="button"
                onClick={() => setActiveImageIndex(index)}
                aria-label={`View image ${index + 1} of ${productImages.length}`}
                aria-current={isActive}
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '10px',
                  border: isActive ? '2px solid #3d5a3e' : '1px solid rgba(31,31,26,0.15)',
                  backgroundImage: `url(${imgUrl})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  backgroundColor: '#f3efe7',
                  cursor: 'pointer',
                  boxSizing: 'border-box',
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}