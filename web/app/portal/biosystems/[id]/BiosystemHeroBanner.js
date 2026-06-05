'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Cropper from 'react-easy-crop';
import { FiImage, FiUploadCloud, FiVideo, FiX } from 'react-icons/fi';
import portalStyles from '../../portal.module.css';
import PortalModalShell from '../../components/PortalModalShell';
import VideoStreamCard from '../../components/VideoStreamCard';
import styles from './BiosystemHeroBanner.module.css';
import 'react-easy-crop/react-easy-crop.css';

const BANNER_ASPECT = 16 / 5;
const OUTPUT_WIDTH = 1280;
const OUTPUT_HEIGHT = Math.round(OUTPUT_WIDTH / BANNER_ASPECT);
const OUTPUT_QUALITY = 0.86;

function createImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

async function getCroppedImageBlob(imageSrc, pixelCrop) {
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
    canvas.toBlob(resolve, 'image/jpeg', OUTPUT_QUALITY);
  });

  if (!blob) {
    throw new Error('Failed to create image blob');
  }

  return blob;
}

function blobToBase64DataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export default function BiosystemHeroBanner({
  biosystemId,
  biosystem,
  authedFetch,
  coreApiBaseUrl,
  heroImageUrl,
  onUploadSuccess,
  cameraDevice,
}) {
  const fileInputRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState(heroImageUrl || '');
  const [draftImageUrl, setDraftImageUrl] = useState('');
  const [isCropOpen, setIsCropOpen] = useState(false);
  const [isApplyingCrop, setIsApplyingCrop] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [viewMode, setViewMode] = useState('image');
  const [videoRefreshSignal, setVideoRefreshSignal] = useState(0);

  const hasCameraCapability = Boolean(cameraDevice);

  useEffect(() => {
    setPreviewUrl(heroImageUrl || '');
  }, [heroImageUrl]);

  useEffect(() => {
    return () => {
      if (draftImageUrl && draftImageUrl.startsWith('blob:')) {
        URL.revokeObjectURL(draftImageUrl);
      }
    };
  }, [draftImageUrl]);

  const closeCropDialog = useCallback(() => {
    setIsCropOpen(false);
    if (draftImageUrl && draftImageUrl.startsWith('blob:')) {
      URL.revokeObjectURL(draftImageUrl);
      setDraftImageUrl('');
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [draftImageUrl]);

  function handleOpenPicker() {
    setUploadError('');
    fileInputRef.current?.click();
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (draftImageUrl && draftImageUrl.startsWith('blob:')) {
      URL.revokeObjectURL(draftImageUrl);
    }

    const localDraftUrl = URL.createObjectURL(file);
    setDraftImageUrl(localDraftUrl);
    setCrop({ x: 0, y: 0 });
    setCroppedAreaPixels(null);
    setIsCropOpen(true);
  }

  const handleCropComplete = useCallback((_, pixels) => {
    setCroppedAreaPixels(pixels);
  }, []);

  const handleApplyCrop = useCallback(async () => {
    if (!draftImageUrl || !croppedAreaPixels) return;

    setIsApplyingCrop(true);
    try {
      const blob = await getCroppedImageBlob(draftImageUrl, croppedAreaPixels);
      const dataUrl = await blobToBase64DataUrl(blob);

      setIsUploading(true);
      setUploadError('');

      const response = await authedFetch(
        `${coreApiBaseUrl}/biosystem/${biosystemId}/hero-image`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image_data_url: dataUrl }),
        },
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error?.message || 'Upload failed');
      }

      const result = await response.json();
      setPreviewUrl(result.hero_image_url || '');
      closeCropDialog();

      if (onUploadSuccess) {
        onUploadSuccess(result.hero_image_url);
      }
    } catch (err) {
      setUploadError(err.message || 'Upload failed');
    } finally {
      setIsApplyingCrop(false);
      setIsUploading(false);
    }
  }, [closeCropDialog, croppedAreaPixels, draftImageUrl, biosystemId, authedFetch, coreApiBaseUrl, onUploadSuccess]);

  const handleRemoveImage = useCallback(async () => {
    if (!previewUrl) return;

    setIsRemoving(true);
    setUploadError('');

    try {
      const response = await authedFetch(
        `${coreApiBaseUrl}/biosystem/${biosystemId}/hero-image`,
        { method: 'DELETE' },
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error?.message || 'Remove failed');
      }

      setPreviewUrl('');

      if (onUploadSuccess) {
        onUploadSuccess(null);
      }
    } catch (err) {
      setUploadError(err.message || 'Remove failed');
    } finally {
      setIsRemoving(false);
    }
  }, [previewUrl, biosystemId, authedFetch, coreApiBaseUrl, onUploadSuccess]);

  const handleChangeViewMode = useCallback((mode) => {
    setViewMode(mode);
    if (mode === 'stream') {
      setVideoRefreshSignal((prev) => prev + 1);
    }
  }, []);

  return (
    <>
      <section className={styles.banner} aria-label="Biosystem banner">
        <div className={styles.viewModeTabs}>
          <button
            type="button"
            className={`${styles.viewModeTab} ${viewMode === 'image' ? styles.viewModeTabActive : ''}`}
            onClick={() => handleChangeViewMode('image')}
          >
            <FiImage aria-hidden="true" />
            <span>Image</span>
          </button>
          <button
            type="button"
            className={`${styles.viewModeTab} ${viewMode === 'stream' ? styles.viewModeTabActive : ''}`}
            onClick={() => handleChangeViewMode('stream')}
            disabled={!hasCameraCapability}
          >
            <FiVideo aria-hidden="true" />
            <span>Live stream</span>
          </button>
        </div>

        {viewMode === 'image' ? (
          <div
            className={`${styles.media} ${!previewUrl ? styles.mediaEmpty : ''}`}
            style={previewUrl ? { backgroundImage: `url(${previewUrl})` } : undefined}
          >
          {!previewUrl ? (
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
            <button
              type="button"
              className={styles.overlayButton}
              onClick={handleOpenPicker}
              disabled={isUploading || isRemoving}
            >
              <FiUploadCloud aria-hidden="true" />
              <span>{previewUrl ? 'Change image' : 'Upload image'}</span>
            </button>
            {previewUrl ? (
              <button
                type="button"
                className={styles.overlayButton}
                onClick={() => {
                  void handleRemoveImage();
                }}
                aria-label="Remove banner image"
                disabled={isRemoving}
              >
                <FiX aria-hidden="true" />
                <span>{isRemoving ? 'Removing...' : 'Remove'}</span>
              </button>
            ) : null}
          </div>

          {uploadError && (
            <div className={styles.errorMessage} role="alert">
              {uploadError}
            </div>
          )}
          </div>
        ) : (
          <div className={styles.videoStreamWrapper}>
            {hasCameraCapability ? (
              <VideoStreamCard
                deviceId={cameraDevice.id}
                terrarium={biosystem}
                authedFetch={authedFetch}
                coreApiBaseUrl={coreApiBaseUrl}
                refreshSignal={videoRefreshSignal}
              />
            ) : (
              <div className={styles.media}>
                <div className={styles.emptyState}>
                  <span className={styles.emptyIcon}>
                    <FiVideo />
                  </span>
                  <p className={styles.instruction}>No camera device connected</p>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <PortalModalShell
        isOpen={isCropOpen}
        onClose={() => {
          if (isApplyingCrop || isUploading) return;
          closeCropDialog();
        }}
        closeDisabled={isApplyingCrop || isUploading}
        titleId="banner-crop-title"
        kicker="Image crop"
        title="Adjust banner"
        icon={<FiImage size={18} aria-hidden="true" />}
        iconToneClassName="rgbVerifyIconIdle"
        modalClassName={styles.cropModal}
        bodyClassName={styles.cropBody}
        footer={(
          <div className={styles.cropFooter}>
            <button type="button" className={portalStyles.ghostButton} onClick={closeCropDialog} disabled={isApplyingCrop || isUploading}>
              Cancel
            </button>
            <button
              type="button"
              className={`${portalStyles.ghostButton} ${styles.cropApplyButton}`}
              onClick={() => {
                void handleApplyCrop();
              }}
              disabled={isApplyingCrop || isUploading}
            >
              {isApplyingCrop || isUploading ? 'Uploading...' : 'Apply crop'}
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
