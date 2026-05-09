'use client';

import { markdown } from '@codemirror/lang-markdown';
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

function normalizeSlug(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function buildInitialValues(initialPost, categories) {
  if (!initialPost) {
    return {
      title: '',
      slug: '',
      category: categories?.[0]?.slug || '',
      author: 'Phasmida Team',
      excerpt: '',
      body: '',
      status: 'draft',
      image: '',
      imageName: '',
    };
  }

  return {
    title: initialPost.title || '',
    slug: initialPost.slug || '',
    category: initialPost.category || categories?.[0]?.slug || '',
    author: initialPost.author || 'Phasmida Team',
    excerpt: initialPost.excerpt || '',
    body: initialPost.body || '',
    status: initialPost.status || (initialPost.published ? 'published' : 'draft'),
    image: initialPost.image || '',
    imageName: initialPost.imageName || '',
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
  const changes = state.changeByRange((range) => {
    const selected = state.sliceDoc(range.from, range.to);
    const insert = `${before}${selected}${after}`;
    return {
      changes: { from: range.from, to: range.to, insert },
      range: range.empty
        ? { anchor: range.from + before.length }
        : { anchor: range.from, head: range.from + insert.length },
    };
  });
  view.dispatch(state.update(changes, { selection: changes.selection, scrollIntoView: true }));
  view.focus();
}

function prefixLines(view, prefix) {
  if (!view) return;
  const { state } = view;
  const changes = state.changeByRange((range) => {
    const lineFrom = state.doc.lineAt(range.from);
    const lineTo = state.doc.lineAt(range.to);
    const insert = [];
    for (let n = lineFrom.number; n <= lineTo.number; n += 1) {
      const line = state.doc.line(n);
      insert.push({ from: line.from, insert: prefix });
    }
    const offset = prefix.length * (lineTo.number - lineFrom.number + 1);
    return {
      changes: insert,
      range: { anchor: range.from + prefix.length, head: range.to + offset },
    };
  });
  view.dispatch(state.update(changes, { selection: changes.selection, scrollIntoView: true }));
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
  const [image, setImage] = useState(initialValues.image);
  const [imageName, setImageName] = useState(initialValues.imageName);
  const [pendingImageFile, setPendingImageFile] = useState(null);
  const [pendingPreview, setPendingPreview] = useState('');
  const [editorTab, setEditorTab] = useState('write');
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef(null);
  const editorViewRef = useRef(null);
  const { isDark } = useTheme();
  const markdownExtensions = useMemo(() => [markdown(), editorTheme, EditorView.lineWrapping], []);

  async function handleSubmit(event) {
    event.preventDefault();
    await onSave({
      title,
      slug,
      category,
      author,
      excerpt,
      body,
      status,
      image: image || null,
      imageName: imageName || null,
    });
  }

  const acceptFile = useCallback((file) => {
    if (!file) return;
    setPendingImageFile(file);
    if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    setPendingPreview(URL.createObjectURL(file));
  }, [pendingPreview]);

  function handleSelectImage(event) {
    const file = event.target.files?.[0];
    acceptFile(file);
  }

  async function handleUploadPendingImage() {
    if (!pendingImageFile) return;
    const result = await onUploadImage(pendingImageFile);
    if (!result) return;
    setImage(result.image_url || '');
    setImageName(result.image_name || pendingImageFile.name);
    if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    setPendingPreview('');
    setPendingImageFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function handleRemoveImage() {
    if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    setImage('');
    setImageName('');
    setPendingImageFile(null);
    setPendingPreview('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function openFilePicker() {
    fileInputRef.current?.click();
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) acceptFile(file);
  }

  const previewSrc = pendingPreview || image;
  const hasImage = Boolean(previewSrc);

  return (
    <form onSubmit={handleSubmit} className={portalStyles.bsBody}>
      {error ? <p className={portalStyles.message}>{error}</p> : null}
      {notice ? <p className={styles.noticeBar}>{notice}</p> : null}

      {/* Post details */}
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
              {categories.map((entry) => (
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

      {/* Cover image */}
      <section className={portalStyles.panel}>
        <h3 className={portalStyles.panelTitle}>
          <FiImage aria-hidden="true" />
          <span>Cover image</span>
        </h3>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleSelectImage}
          className={styles.hiddenFileInput}
        />

        {hasImage ? (
          <div className={styles.imageRow}>
            <div className={styles.imageThumb}>
              <Image
                src={previewSrc}
                alt="Cover preview"
                width={520}
                height={300}
                unoptimized
                className={styles.imageThumbImg}
              />
            </div>
            <div className={styles.imageInfo}>
              <p className={styles.imageNameText}>
                {pendingImageFile ? pendingImageFile.name : imageName || 'Cover image'}
              </p>
              <p className={styles.imageHint}>
                {pendingImageFile
                  ? 'Pending upload — click Upload to save.'
                  : 'Stored on Azure Blob Storage.'}
              </p>
              <div className={styles.imageActions}>
                {pendingImageFile ? (
                  <button
                    type="button"
                    className={portalStyles.bsPrimaryBtn}
                    onClick={handleUploadPendingImage}
                    disabled={uploadBusy || busy}
                  >
                    <FiUploadCloud aria-hidden="true" />
                    <span>{uploadBusy ? 'Uploading…' : 'Upload'}</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  className={portalStyles.bsSecondaryBtn}
                  onClick={openFilePicker}
                  disabled={uploadBusy || busy}
                >
                  <FiImage aria-hidden="true" />
                  <span>Replace</span>
                </button>
                <button
                  type="button"
                  className={`${portalStyles.bsSecondaryBtn} ${styles.dangerButton}`}
                  onClick={handleRemoveImage}
                  disabled={uploadBusy || busy}
                >
                  <FiTrash2 aria-hidden="true" />
                  <span>Remove</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className={`${styles.dropzone} ${dragActive ? styles.dropzoneActive : ''}`}
            onClick={openFilePicker}
            onDragOver={(event) => { event.preventDefault(); setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            disabled={uploadBusy || busy}
          >
            <FiUploadCloud className={styles.dropzoneIcon} aria-hidden="true" />
            <span className={styles.dropzoneTitle}>Drop image here or click to browse</span>
            <span className={styles.dropzoneHint}>PNG · JPG · WEBP · GIF · up to 5 MB</span>
          </button>
        )}
      </section>

      {/* Markdown content */}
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
    </form>
  );
}
