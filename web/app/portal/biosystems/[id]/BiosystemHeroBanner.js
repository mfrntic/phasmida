'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Cropper from 'react-easy-crop';
import { FiImage, FiUploadCloud, FiVideo, FiX } from 'react-icons/fi';
import portalStyles from '../../portal.module.css';
import PortalModalShell from '../../components/PortalModalShell';
import styles from './BiosystemHeroBanner.module.css';
import 'react-easy-crop/react-easy-crop.css';

const BANNER_ASPECT = 16 / 5;
const OUTPUT_WIDTH = 1600;
const OUTPUT_HEIGHT = Math.round(OUTPUT_WIDTH / BANNER_ASPECT);

function createImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

async function getCroppedImageObjectUrl(imageSrc, pixelCrop) {
  if (!pixelCrop) {
    throw new Error('Missing crop area');
  }

  const image = await createImage(imageSrc);
  const canvas = document.createElement('canvas');
  canvas.width = OUTPUT_WIDTH;
  canvas.height = OUTPUT_HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas not supported');
  }

  ctx.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    OUTPUT_WIDTH,
    OUTPUT_HEIGHT
  );

  const blob = await new Promise((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', 0.92);
  });

  if (!blob) {
    throw new Error('Failed to create image blob');
  }

  return URL.createObjectURL(blob);
}

export default function BiosystemHeroBanner() {
  const fileInputRef = useRef(null);
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState('');
  const [draftImageUrl, setDraftImageUrl] = useState('');
  const [isCropOpen, setIsCropOpen] = useState(false);
  const [isApplyingCrop, setIsApplyingCrop] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

  useEffect(() => {
    return () => {
      if (bannerPreviewUrl) {
        URL.revokeObjectURL(bannerPreviewUrl);
      }
      if (draftImageUrl) {
        URL.revokeObjectURL(draftImageUrl);
      }
    };
  }, [bannerPreviewUrl, draftImageUrl]);

  const closeCropDialog = useCallback(() => {
    setIsCropOpen(false);
    if (draftImageUrl) {
      URL.revokeObjectURL(draftImageUrl);
      setDraftImageUrl('');
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [draftImageUrl]);

  function handleOpenPicker() {
    fileInputRef.current?.click();
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (draftImageUrl) {
      URL.revokeObjectURL(draftImageUrl);
    }

    const localDraftUrl = URL.createObjectURL(file);
    setDraftImageUrl(localDraftUrl);
    setCrop({ x: 0, y: 0 });
    setCroppedAreaPixels(null);
    setIsCropOpen(true);
  }

  function handleResetPreview() {
    if (bannerPreviewUrl) {
      URL.revokeObjectURL(bannerPreviewUrl);
    }

    setBannerPreviewUrl('');

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  const handleCropComplete = useCallback((_, pixels) => {
    setCroppedAreaPixels(pixels);
  }, []);

  const handleApplyCrop = useCallback(async () => {
    if (!draftImageUrl) return;

    setIsApplyingCrop(true);
    try {
      const nextPreviewUrl = await getCroppedImageObjectUrl(draftImageUrl, croppedAreaPixels);
      setBannerPreviewUrl((prevUrl) => {
        if (prevUrl) {
          URL.revokeObjectURL(prevUrl);
        }
        return nextPreviewUrl;
      });
      closeCropDialog();
    } catch {
      // Keep current preview unchanged when crop export fails.
    } finally {
      setIsApplyingCrop(false);
    }
  }, [closeCropDialog, croppedAreaPixels, draftImageUrl]);

  return (
    <>
      <section className={styles.banner} aria-label="Biosystem banner">
        <div
          className={`${styles.media} ${!bannerPreviewUrl ? styles.mediaEmpty : ''}`}
          style={bannerPreviewUrl ? { backgroundImage: `url(${bannerPreviewUrl})` } : undefined}
        >
          {!bannerPreviewUrl ? (
            <div className={styles.emptyState}>
              <span className={styles.emptyIcon} aria-hidden="true"><FiImage /></span>
              <p className={styles.instruction}>Upload an image of your biosystem here.</p>
            </div>
          ) : null}

          <div className={styles.controls}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className={styles.hiddenInput}
              onChange={handleFileChange}
            />
            <button type="button" className={styles.overlayButton} onClick={handleOpenPicker}>
              <FiUploadCloud aria-hidden="true" />
              <span>{bannerPreviewUrl ? 'Change image' : 'Upload image'}</span>
            </button>
            {bannerPreviewUrl ? (
              <button type="button" className={styles.overlayButton} onClick={handleResetPreview} aria-label="Remove banner image">
                <FiX aria-hidden="true" />
                <span>Remove</span>
              </button>
            ) : null}
            <button type="button" className={`${styles.overlayButton} ${styles.teaserButton}`} disabled aria-label="Video stream coming soon">
              <FiVideo aria-hidden="true" />
              <span>Video stream soon</span>
            </button>
          </div>
        </div>

        {/* TODO: Hook this CTA to Azure Storage upload flow once backend endpoint contract is finalized. */}
      </section>

      <PortalModalShell
        isOpen={isCropOpen}
        onClose={() => {
          if (isApplyingCrop) return;
          closeCropDialog();
        }}
        closeDisabled={isApplyingCrop}
        titleId="banner-crop-title"
        kicker="Image crop"
        title="Adjust banner"
        icon={<FiImage size={18} aria-hidden="true" />}
        iconToneClassName="rgbVerifyIconIdle"
        modalClassName={styles.cropModal}
        bodyClassName={styles.cropBody}
        footer={(
          <div className={styles.cropFooter}>
            <button type="button" className={portalStyles.ghostButton} onClick={closeCropDialog} disabled={isApplyingCrop}>
              Cancel
            </button>
            <button
              type="button"
              className={`${portalStyles.ghostButton} ${styles.cropApplyButton}`}
              onClick={() => {
                void handleApplyCrop();
              }}
              disabled={isApplyingCrop}
            >
              {isApplyingCrop ? 'Applying...' : 'Apply crop'}
            </button>
          </div>
        )}
      >
        <div className={styles.cropCanvasWrap}>
          {draftImageUrl ? (
            <Cropper
              image={draftImageUrl}
              crop={crop}
              zoom={1}
              aspect={BANNER_ASPECT}
              onCropChange={setCrop}
              onCropComplete={handleCropComplete}
              showGrid={false}
              objectFit="contain"
              zoomWithScroll={false}
              restrictPosition={false}
            />
          ) : null}
        </div>
      </PortalModalShell>
    </>
  );
}
