'use client';

import { markdown } from '@codemirror/lang-markdown';
import { EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import CodeMirror from '@uiw/react-codemirror';
import Image from 'next/image';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  FiBold,
  FiCode,
  FiEdit3,
  FiEye,
  FiImage,
  FiItalic,
  FiLink,
  FiList,
  FiTrash2,
  FiType,
  FiUploadCloud,
} from 'react-icons/fi';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useTheme } from '@/lib/use-theme';
import styles from '../blog.module.css';
import portalStyles from '../../../portal.module.css';

const MAX_IMAGES = 10;

function normalizeSlug(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function normalizeImageEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const url = String(entry.url || entry.image_url || '').trim();
  if (!url) return null;

  const name = String(entry.name || entry.image_name || '').trim();
  const alt = String(entry.alt || '').trim();

  return {
    id: String(entry.id || entry.image_id || name || url),
    url,
    name: name || null,
    alt: alt || null,
    isCover: Boolean(entry.isCover),
  };
}

function normalizeImages(images, fallbackImage, fallbackImageName) {
  const normalized = [];
  const source = Array.isArray(images) ? images : [];

  for (const entry of source) {
    const parsed = normalizeImageEntry(entry);
    if (!parsed) continue;
    if (normalized.some((item) => item.url === parsed.url)) continue;
    normalized.push(parsed);
    if (normalized.length >= MAX_IMAGES) break;
  }

  if (normalized.length === 0 && fallbackImage) {
    normalized.push({
      id: String(fallbackImageName || fallbackImage),
      url: String(fallbackImage),
      name: fallbackImageName || null,
      alt: null,
      isCover: true,
    });
  }

  const coverIndex = normalized.findIndex((item) => item.isCover);
  const selectedCover = coverIndex >= 0 ? coverIndex : normalized.length > 0 ? 0 : -1;

  if (selectedCover >= 0) {
    for (let index = 0; index < normalized.length; index += 1) {
      normalized[index].isCover = index === selectedCover;
    }
  }

  return normalized;
}

function extractMarkdownImageUrls(markdownBody) {
  const body = String(markdownBody || '');
  const urls = new Set();
  const imageRegex = /!\[[^\]]*\]\(([^)]+)\)/g;
  let match = imageRegex.exec(body);

  while (match) {
    const raw = String(match[1] || '').trim();
    const firstToken = raw.split(/\s+"/)[0]?.trim();
    const unwrapped = firstToken?.startsWith('<') && firstToken?.endsWith('>')
      ? firstToken.slice(1, -1).trim()
      : firstToken;

    if (unwrapped) urls.add(unwrapped);
    match = imageRegex.exec(body);
  }

  return urls;
}

function getCoverImage(images) {
  const list = Array.isArray(images) ? images : [];
  return list.find((entry) => entry.isCover) || list[0] || null;
}

function buildInitialValues(initialPost, categories) {
  const validCategories = Array.isArray(categories) ? categories : [];
  const fallbackCategory = validCategories?.[0]?.slug || '';

  if (!initialPost) {
    return {
      title: '',
      slug: '',
      category: fallbackCategory,
      author: 'Phasmida Team',
      excerpt: '',
      body: '',
      status: 'draft',
      images: [],
    };
  }

  return {
    title: initialPost.title || '',
    slug: initialPost.slug || '',
    category: initialPost.category || fallbackCategory,
    author: initialPost.author || 'Phasmida Team',
    excerpt: initialPost.excerpt || '',
    body: initialPost.body || '',
    status: initialPost.status || (initialPost.published ? 'published' : 'draft'),
    images: normalizeImages(initialPost.images, initialPost.image, initialPost.imageName),
  };
}

const editorTheme = EditorView.theme({
  '&': { height: '100%', fontSize: '13px' },
  '.cm-scroller': {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    lineHeight: '1.55',
  },
  '.cm-content': { padding: '12px 8px' },
});

function wrapSelection(view, before, after = before) {
  if (!view) return;
  const { state } = view;
  const result = state.changeByRange((range) => {
    const selected = state.sliceDoc(range.from, range.to);
    const insert = `${before}${selected}${after}`;
    return {
      changes: { from: range.from, to: range.to, insert },
      range: range.empty
        ? EditorSelection.range(range.from + before.length)
        : EditorSelection.range(range.from, range.from + insert.length),
    };
  });
  if (!result) return;
  view.dispatch(state.update({ ...result, scrollIntoView: true }));
  view.focus();
}

function prefixLines(view, prefix) {
  if (!view) return;
  const { state } = view;
  const result = state.changeByRange((range) => {
    const lineFrom = state.doc.lineAt(range.from);
    const lineTo = state.doc.lineAt(range.to);
    const insert = [];
    for (let n = lineFrom.number; n <= lineTo.number; n += 1) {
      const line = state.doc.line(n);
      insert.push({ from: line.from, to: line.from, insert: prefix });
    }
    const offset = prefix.length * (lineTo.number - lineFrom.number + 1);
    return {
      changes: insert,
      range: EditorSelection.range(range.from + prefix.length, range.to + offset),
    };
  });
  if (!result) return;
  view.dispatch(state.update({ ...result, scrollIntoView: true }));
  view.focus();
}

function insertImageAtCursor(view, url, alt) {
  if (!view || !url) return;
  const safeAlt = String(alt || 'Image').trim() || 'Image';
  const markdownImage = `\n![${safeAlt}](${String(url).trim()})\n`;
  const { state } = view;
  const currentPos = state.selection.main.head;

  view.dispatch({
    changes: { from: currentPos, insert: markdownImage },
    selection: { anchor: currentPos + markdownImage.length },
    scrollIntoView: true,
  });

  view.focus();
}

export default function BlogEditorForm({
  mode,
  initialPost,
  categories,
  busy,
  uploadBusy,
  notice,
  error,
  onSave,
  onDelete,
  onUploadImage,
}) {
  const initialValues = buildInitialValues(initialPost, categories);
  const [title, setTitle] = useState(initialValues.title);
  const [slug, setSlug] = useState(initialValues.slug);
  const [category, setCategory] = useState(initialValues.category);
  const [author, setAuthor] = useState(initialValues.author);
  const [excerpt, setExcerpt] = useState(initialValues.excerpt);
  const [body, setBody] = useState(initialValues.body);
  const [status, setStatus] = useState(initialValues.status);
  const [images, setImages] = useState(initialValues.images);
  const [editorTab, setEditorTab] = useState('write');
  const [dragActive, setDragActive] = useState(false);
  const [localError, setLocalError] = useState('');
  const [showImageInsertModal, setShowImageInsertModal] = useState(false);
  const [imageInsertUrl, setImageInsertUrl] = useState('');
  const [imageAltText, setImageAltText] = useState('');

  const fileInputRef = useRef(null);
  const editorViewRef = useRef(null);
  const { isDark } = useTheme();
  const markdownExtensions = useMemo(() => [markdown(), editorTheme, EditorView.lineWrapping], []);
  const safeCategories = useMemo(() => (Array.isArray(categories) ? categories : []), [categories]);
  const markdownImageUrls = useMemo(() => extractMarkdownImageUrls(body), [body]);
  const coverImage = useMemo(() => getCoverImage(images), [images]);

  async function handleSubmit(event) {
    event.preventDefault();
    setLocalError('');

    const normalizedImages = normalizeImages(images);
    const cover = getCoverImage(normalizedImages);

    await onSave({
      title,
      slug,
      category,
      author,
      excerpt,
      body,
      status,
      images: normalizedImages.map((item) => ({
        url: item.url,
        name: item.name,
        alt: item.alt,
        isCover: item.isCover,
      })),
      image: cover?.url || null,
      imageName: cover?.name || null,
    });
  }

  const openFilePicker = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const uploadFiles = useCallback(async (fileList) => {
    const files = Array.from(fileList || []).filter((file) => file?.type?.startsWith('image/'));
    if (files.length === 0) return;

    setLocalError('');
    const availableSlots = MAX_IMAGES - images.length;
    if (availableSlots <= 0) {
      setLocalError(`Maximum ${MAX_IMAGES} images allowed.`);
      return;
    }

    const accepted = files.slice(0, availableSlots);
    const uploaded = [];

    for (const file of accepted) {
      const result = await onUploadImage(file);
      if (!result?.image_url) continue;
      uploaded.push(
        normalizeImageEntry({
          id: result.image_id || result.image_name || result.image_url,
          url: result.image_url,
          name: result.image_name || file.name,
          alt: file.name,
          isCover: false,
        })
      );
    }

    if (uploaded.length > 0) {
      setImages((prev) => normalizeImages([...prev, ...uploaded]));
    }

    if (files.length > accepted.length) {
      setLocalError(`Only ${MAX_IMAGES} images can be attached to a post.`);
    }

    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [images.length, onUploadImage]);

  function handleSelectImage(event) {
    void uploadFiles(event.target.files);
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragActive(false);
    void uploadFiles(event.dataTransfer?.files || []);
  }

  function handleSetCover(url) {
    setImages((prev) => prev.map((item) => ({ ...item, isCover: item.url === url })));
  }

  function handleRemoveImage(url) {
    if (markdownImageUrls.has(url)) {
      setLocalError('Cannot remove an image that is currently used in markdown content.');
      return;
    }
    setLocalError('');
    setImages((prev) => normalizeImages(prev.filter((item) => item.url !== url)));
  }

  function handleOpenInsertModal(prefillUrl = '') {
    setImageInsertUrl(prefillUrl);
    setImageAltText('');
    setShowImageInsertModal(true);
  }

  function handleInsertFromModal() {
    if (!imageInsertUrl.trim()) {
      setLocalError('Image URL is required for markdown insert.');
      return;
    }

    insertImageAtCursor(editorViewRef.current, imageInsertUrl.trim(), imageAltText.trim());
    setShowImageInsertModal(false);
    setImageInsertUrl('');
    setImageAltText('');
    setLocalError('');
  }

  const hasImages = images.length > 0;

  return (
    <form onSubmit={handleSubmit} className={portalStyles.bsBody}>
      {error ? <p className={portalStyles.message}>{error}</p> : null}
      {localError ? <p className={portalStyles.message}>{localError}</p> : null}
      {notice ? <p className={styles.noticeBar}>{notice}</p> : null}

      <section className={portalStyles.panel}>
        <h3 className={portalStyles.panelTitle}>
          <FiType aria-hidden="true" />
          <span>Post details</span>
        </h3>

        <div className={styles.detailsGrid}>
          <label className={`${portalStyles.bsField} ${styles.colSpan2}`}>
            <span className={portalStyles.bsLabel}>Title</span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={180}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className={portalStyles.bsInput}
              placeholder="Post title"
            />
          </label>

          <label className={portalStyles.bsField}>
            <span className={portalStyles.bsLabel}>Slug</span>
            <div className={styles.slugRow}>
              <input
                type="text"
                required
                minLength={3}
                maxLength={180}
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
                className={portalStyles.bsInput}
                placeholder="post-slug"
              />
              <button
                type="button"
                className={portalStyles.bsSecondaryBtn}
                onClick={() => setSlug(normalizeSlug(title))}
                disabled={!title}
              >
                Generate
              </button>
            </div>
          </label>

          <label className={portalStyles.bsField}>
            <span className={portalStyles.bsLabel}>Status</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className={portalStyles.bsSelect}
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </label>

          <label className={portalStyles.bsField}>
            <span className={portalStyles.bsLabel}>Category</span>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className={portalStyles.bsSelect}
              required
            >
              {safeCategories.map((entry) => (
                <option key={entry.slug} value={entry.slug}>
                  {entry.name}
                </option>
              ))}
            </select>
          </label>

          <label className={portalStyles.bsField}>
            <span className={portalStyles.bsLabel}>Author</span>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={author}
              onChange={(event) => setAuthor(event.target.value)}
              className={portalStyles.bsInput}
              placeholder="Author"
            />
          </label>

          <label className={`${portalStyles.bsField} ${styles.colSpan2}`}>
            <span className={portalStyles.bsLabel}>Excerpt</span>
            <textarea
              value={excerpt}
              onChange={(event) => setExcerpt(event.target.value)}
              minLength={10}
              maxLength={800}
              className={portalStyles.bsTextarea}
              rows={3}
              required
              placeholder="Short summary shown in lists and SEO"
            />
          </label>
        </div>
      </section>

      <section className={portalStyles.panel}>
        <h3 className={portalStyles.panelTitle}>
          <FiImage aria-hidden="true" />
          <span>Image gallery ({images.length}/{MAX_IMAGES})</span>
        </h3>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleSelectImage}
          className={styles.hiddenFileInput}
        />

        <button
          type="button"
          className={`${styles.dropzone} ${dragActive ? styles.dropzoneActive : ''}`}
          onClick={openFilePicker}
          onDragOver={(event) => { event.preventDefault(); setDragActive(true); }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          disabled={uploadBusy || busy || images.length >= MAX_IMAGES}
        >
          <FiUploadCloud className={styles.dropzoneIcon} aria-hidden="true" />
          <span className={styles.dropzoneTitle}>Drop images here or click to browse</span>
          <span className={styles.dropzoneHint}>PNG · JPG · WEBP · GIF · up to 5 MB each · max {MAX_IMAGES}</span>
        </button>

        {hasImages ? (
          <div className={styles.galleryGrid}>
            {images.map((item) => (
              <article key={item.id || item.url} className={styles.galleryCard}>
                <div className={styles.galleryThumbWrap}>
                  <Image
                    src={item.url}
                    alt={item.alt || item.name || 'Blog image'}
                    width={340}
                    height={190}
                    unoptimized
                    className={styles.galleryThumb}
                  />
                  {item.isCover ? <span className={styles.coverBadge}>Cover</span> : null}
                </div>
                <div className={styles.galleryMeta}>
                  <p className={styles.imageNameText}>{item.name || 'Image'}</p>
                  <div className={styles.galleryActions}>
                    <button
                      type="button"
                      className={portalStyles.bsSecondaryBtn}
                      onClick={() => handleSetCover(item.url)}
                      disabled={busy || uploadBusy || item.isCover}
                    >
                      Set as cover
                    </button>
                    <button
                      type="button"
                      className={portalStyles.bsSecondaryBtn}
                      onClick={() => insertImageAtCursor(editorViewRef.current, item.url, item.alt || item.name || 'Image')}
                      disabled={busy || uploadBusy}
                    >
                      Use in content
                    </button>
                    <button
                      type="button"
                      className={`${portalStyles.bsSecondaryBtn} ${styles.dangerButton}`}
                      onClick={() => handleRemoveImage(item.url)}
                      disabled={busy || uploadBusy}
                    >
                      <FiTrash2 aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : null}

        {coverImage ? (
          <p className={styles.imageHint}>Active cover: {coverImage.name || coverImage.url}</p>
        ) : null}
      </section>

      <section className={portalStyles.panel}>
        <div className={styles.editorHeader}>
          <h3 className={portalStyles.panelTitle} style={{ marginBottom: 0 }}>
            <FiEdit3 aria-hidden="true" />
            <span>Content</span>
          </h3>
          <div className={styles.editorTabs} role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={editorTab === 'write'}
              className={`${styles.editorTab} ${editorTab === 'write' ? styles.editorTabActive : ''}`}
              onClick={() => setEditorTab('write')}
            >
              <FiEdit3 aria-hidden="true" />
              <span>Write</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={editorTab === 'preview'}
              className={`${styles.editorTab} ${editorTab === 'preview' ? styles.editorTabActive : ''}`}
              onClick={() => setEditorTab('preview')}
            >
              <FiEye aria-hidden="true" />
              <span>Preview</span>
            </button>
          </div>
        </div>

        {editorTab === 'write' ? (
          <div className={styles.editorShell}>
            <div className={styles.editorToolbar}>
              <button type="button" className={styles.toolbarBtn} title="Heading" onClick={() => prefixLines(editorViewRef.current, '## ')}>
                H
              </button>
              <button type="button" className={styles.toolbarBtn} title="Bold" onClick={() => wrapSelection(editorViewRef.current, '**')}>
                <FiBold aria-hidden="true" />
              </button>
              <button type="button" className={styles.toolbarBtn} title="Italic" onClick={() => wrapSelection(editorViewRef.current, '_')}>
                <FiItalic aria-hidden="true" />
              </button>
              <button type="button" className={styles.toolbarBtn} title="Inline code" onClick={() => wrapSelection(editorViewRef.current, '`')}>
                <FiCode aria-hidden="true" />
              </button>
              <button type="button" className={styles.toolbarBtn} title="Link" onClick={() => wrapSelection(editorViewRef.current, '[', '](url)')}>
                <FiLink aria-hidden="true" />
              </button>
              <button type="button" className={styles.toolbarBtn} title="Bullet list" onClick={() => prefixLines(editorViewRef.current, '- ')}>
                <FiList aria-hidden="true" />
              </button>
              <button type="button" className={styles.toolbarBtn} title="Insert image by URL" onClick={() => handleOpenInsertModal(coverImage?.url || '')}>
                <FiImage aria-hidden="true" />
              </button>
              <span className={styles.toolbarSpacer} />
              <span className={styles.toolbarHint}>Markdown · GFM</span>
            </div>
            <div className={styles.editorBody}>
              <CodeMirror
                value={body}
                onChange={(value) => setBody(value)}
                extensions={markdownExtensions}
                theme={isDark ? 'dark' : 'light'}
                onCreateEditor={(view) => { editorViewRef.current = view; }}
                basicSetup={{
                  foldGutter: false,
                  lineNumbers: false,
                  highlightActiveLine: true,
                  highlightActiveLineGutter: false,
                  bracketMatching: true,
                  autocompletion: false,
                }}
              />
            </div>
          </div>
        ) : (
          <div className={`${styles.editorShell} ${styles.previewShell}`}>
            <div className={styles.previewBody}>
              {body.trim() ? (
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
              ) : (
                <p className={styles.previewEmpty}>Nothing to preview yet.</p>
              )}
            </div>
          </div>
        )}
      </section>

      <div className={styles.actionBar}>
        <button type="submit" className={portalStyles.bsPrimaryBtn} disabled={busy || uploadBusy}>
          {busy ? 'Saving…' : mode === 'create' ? 'Create post' : 'Save changes'}
        </button>
        {mode === 'edit' && onDelete ? (
          <button
            type="button"
            className={`${portalStyles.bsSecondaryBtn} ${styles.dangerButton}`}
            disabled={busy || uploadBusy}
            onClick={() => onDelete()}
          >
            <FiTrash2 aria-hidden="true" />
            <span>Delete post</span>
          </button>
        ) : null}
      </div>

      {showImageInsertModal ? (
        <div
          className={styles.modalOverlay}
          onClick={() => {
            setShowImageInsertModal(false);
            setImageInsertUrl('');
            setImageAltText('');
          }}
        >
          <div className={styles.modalContent} onClick={(event) => event.stopPropagation()}>
            <h3 className={styles.modalTitle}>Insert Image</h3>
            <p className={styles.modalHint}>Enter image URL or pick one from gallery below.</p>

            <label className={portalStyles.bsField}>
              <span className={portalStyles.bsLabel}>Image URL</span>
              <input
                type="text"
                value={imageInsertUrl}
                onChange={(event) => setImageInsertUrl(event.target.value)}
                className={portalStyles.bsInput}
                placeholder="https://example.com/image.jpg"
                autoFocus
              />
            </label>

            <label className={portalStyles.bsField}>
              <span className={portalStyles.bsLabel}>Alt text (optional)</span>
              <input
                type="text"
                value={imageAltText}
                onChange={(event) => setImageAltText(event.target.value)}
                className={portalStyles.bsInput}
                placeholder="Description of image"
              />
            </label>

            {images.length > 0 ? (
              <div className={styles.modalImageList}>
                {images.map((item) => (
                  <button
                    type="button"
                    key={`pick-${item.id || item.url}`}
                    className={styles.modalImageButton}
                    onClick={() => {
                      setImageInsertUrl(item.url);
                      setImageAltText(item.alt || item.name || 'Image');
                    }}
                  >
                    {item.isCover ? 'Cover: ' : ''}
                    {item.name || item.url}
                  </button>
                ))}
              </div>
            ) : null}

            <div className={styles.modalActions}>
              <button type="button" className={portalStyles.bsPrimaryBtn} onClick={handleInsertFromModal}>
                Insert Image
              </button>
              <button
                type="button"
                className={portalStyles.bsSecondaryBtn}
                onClick={() => {
                  setShowImageInsertModal(false);
                  setImageInsertUrl('');
                  setImageAltText('');
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </form>
  );
}
