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
  FiTag,
  FiTrash2,
  FiUploadCloud,
} from 'react-icons/fi';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useTheme } from '@/lib/use-theme';
import styles from '../products.module.css';
import portalStyles from '../../../portal.module.css';

function parseLines(value) {
  return String(value || '')
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function parseCommaList(value) {
  return String(value || '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function parseSpecs(value) {
  return parseLines(value)
    .map((line) => {
      const separatorIndex = line.indexOf(':');
      if (separatorIndex < 1) {
        return null;
      }

      const label = line.slice(0, separatorIndex).trim();
      const itemValue = line.slice(separatorIndex + 1).trim();
      if (!label || !itemValue) {
        return null;
      }

      return { label, value: itemValue };
    })
    .filter(Boolean);
}

function specsToTextareaValue(specs) {
  if (!Array.isArray(specs) || specs.length === 0) return '';
  return specs
    .map((entry) => {
      const label = String(entry?.label || '').trim();
      const value = String(entry?.value || '').trim();
      if (!label || !value) return null;
      return `${label}: ${value}`;
    })
    .filter(Boolean)
    .join('\n');
}

function buildInitialValues(initialProduct, categories, productLines) {
  if (!initialProduct) {
    return {
      name: '',
      sku: '',
      category: categories?.[0] || 'smart-components',
      productLine: productLines?.[0] || 'smart-cloud',
      productGroup: '',
      productSubgroup: '',
      sortOrder: 0,
      price: 0,
      currency: 'EUR',
      description: '',
      longDescription: '',
      bullets: '',
      specs: '',
      sensors: '',
      compatibleSkus: '',
      available: true,
      smartComponent: true,
      waitlistOnly: false,
      requiresCoreUnit: false,
      image: '',
      imageName: '',
    };
  }

  return {
    name: initialProduct.name || '',
    sku: initialProduct.sku || '',
    category: initialProduct.category || categories?.[0] || 'smart-components',
    productLine: initialProduct.productLine || productLines?.[0] || 'smart-cloud',
    productGroup: initialProduct.productGroup || '',
    productSubgroup: initialProduct.productSubgroup || '',
    sortOrder: Number(initialProduct.sortOrder || 0),
    price: Number(initialProduct.price || 0),
    currency: initialProduct.currency || 'EUR',
    description: initialProduct.description || '',
    longDescription: initialProduct.longDescription || '',
    bullets: Array.isArray(initialProduct.bullets) ? initialProduct.bullets.join('\n') : '',
    specs: specsToTextareaValue(initialProduct.specs),
    sensors: Array.isArray(initialProduct.sensors) ? initialProduct.sensors.join(', ') : '',
    compatibleSkus: Array.isArray(initialProduct.compatibleSkus) ? initialProduct.compatibleSkus.join(', ') : '',
    available: Boolean(initialProduct.available),
    smartComponent: Boolean(initialProduct.smartComponent),
    waitlistOnly: Boolean(initialProduct.waitlistOnly),
    requiresCoreUnit: Boolean(initialProduct.requiresCoreUnit),
    image: initialProduct.image || '',
    imageName: initialProduct.imageName || '',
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

export default function ProductEditorForm({
  mode,
  initialProduct,
  categories,
  productLines,
  busy,
  uploadBusy,
  notice,
  error,
  onSave,
  onDelete,
  onUploadImage,
}) {
  const initialValues = buildInitialValues(initialProduct, categories, productLines);
  const [name, setName] = useState(initialValues.name);
  const [sku, setSku] = useState(initialValues.sku);
  const [category, setCategory] = useState(initialValues.category);
  const [productLine, setProductLine] = useState(initialValues.productLine);
  const [productGroup, setProductGroup] = useState(initialValues.productGroup);
  const [productSubgroup, setProductSubgroup] = useState(initialValues.productSubgroup);
  const [sortOrder, setSortOrder] = useState(initialValues.sortOrder);
  const [price, setPrice] = useState(initialValues.price);
  const [currency, setCurrency] = useState(initialValues.currency);
  const [description, setDescription] = useState(initialValues.description);
  const [longDescription, setLongDescription] = useState(initialValues.longDescription);
  const [bullets, setBullets] = useState(initialValues.bullets);
  const [specs, setSpecs] = useState(initialValues.specs);
  const [sensors, setSensors] = useState(initialValues.sensors);
  const [compatibleSkus, setCompatibleSkus] = useState(initialValues.compatibleSkus);
  const [available, setAvailable] = useState(initialValues.available);
  const [smartComponent, setSmartComponent] = useState(initialValues.smartComponent);
  const [waitlistOnly, setWaitlistOnly] = useState(initialValues.waitlistOnly);
  const [requiresCoreUnit, setRequiresCoreUnit] = useState(initialValues.requiresCoreUnit);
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
      name,
      sku,
      category,
      productLine,
      productGroup,
      productSubgroup,
      sortOrder: Number(sortOrder),
      price: Number(price),
      currency,
      description,
      longDescription,
      bullets: parseLines(bullets),
      specs: parseSpecs(specs),
      sensors: parseCommaList(sensors),
      compatibleSkus: parseCommaList(compatibleSkus),
      available,
      smartComponent,
      waitlistOnly,
      requiresCoreUnit,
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

      <section className={portalStyles.panel}>
        <h3 className={portalStyles.panelTitle}>
          <FiTag aria-hidden="true" />
          <span>Product details</span>
        </h3>

        <div className={styles.detailsGrid}>
          <label className={`${portalStyles.bsField} ${styles.colSpan2}`}>
            <span className={portalStyles.bsLabel}>Name</span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={180}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={portalStyles.bsInput}
              placeholder="Product name"
            />
          </label>

          <label className={portalStyles.bsField}>
            <span className={portalStyles.bsLabel}>SKU</span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={100}
              value={sku}
              onChange={(event) => setSku(event.target.value.toUpperCase())}
              className={portalStyles.bsInput}
              placeholder="PHA-BUN-BASIC-001"
            />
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
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </select>
          </label>

          <label className={portalStyles.bsField}>
            <span className={portalStyles.bsLabel}>Product line</span>
            <select
              value={productLine}
              onChange={(event) => setProductLine(event.target.value)}
              className={portalStyles.bsSelect}
              required
            >
              {productLines.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </select>
          </label>

          <label className={portalStyles.bsField}>
            <span className={portalStyles.bsLabel}>Product group</span>
            <input
              type="text"
              value={productGroup}
              onChange={(event) => setProductGroup(event.target.value)}
              className={portalStyles.bsInput}
              placeholder="bundle, sensor, accessory..."
            />
          </label>

          <label className={portalStyles.bsField}>
            <span className={portalStyles.bsLabel}>Product subgroup</span>
            <input
              type="text"
              value={productSubgroup}
              onChange={(event) => setProductSubgroup(event.target.value)}
              className={portalStyles.bsInput}
              placeholder="bundle-basic, env-pro..."
            />
          </label>

          <label className={portalStyles.bsField}>
            <span className={portalStyles.bsLabel}>Sort order</span>
            <input
              type="number"
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
              className={portalStyles.bsInput}
              min={0}
              step={1}
            />
          </label>

          <label className={portalStyles.bsField}>
            <span className={portalStyles.bsLabel}>Price</span>
            <input
              type="number"
              required
              min={0}
              step="0.01"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              className={portalStyles.bsInput}
            />
          </label>

          <label className={portalStyles.bsField}>
            <span className={portalStyles.bsLabel}>Currency</span>
            <input
              type="text"
              value={currency}
              onChange={(event) => setCurrency(event.target.value.toUpperCase())}
              className={portalStyles.bsInput}
              maxLength={5}
            />
          </label>

          <label className={`${portalStyles.bsField} ${styles.colSpan2}`}>
            <span className={portalStyles.bsLabel}>Short description</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              minLength={10}
              maxLength={1000}
              className={portalStyles.bsTextarea}
              rows={3}
              required
              placeholder="Short product summary"
            />
          </label>

          <label className={portalStyles.bsField}>
            <span className={portalStyles.bsLabel}>Sensors (comma separated)</span>
            <input
              type="text"
              value={sensors}
              onChange={(event) => setSensors(event.target.value)}
              className={portalStyles.bsInput}
              placeholder="temperature, humidity"
            />
          </label>

          <label className={portalStyles.bsField}>
            <span className={portalStyles.bsLabel}>Compatible SKUs (comma separated)</span>
            <input
              type="text"
              value={compatibleSkus}
              onChange={(event) => setCompatibleSkus(event.target.value)}
              className={portalStyles.bsInput}
              placeholder="PHA-BUN-BASIC-001"
            />
          </label>

          <label className={`${portalStyles.bsField} ${styles.colSpan2}`}>
            <span className={portalStyles.bsLabel}>Bullets (one per line)</span>
            <textarea
              value={bullets}
              onChange={(event) => setBullets(event.target.value)}
              className={portalStyles.bsTextarea}
              rows={4}
              placeholder="One bullet item per line"
            />
          </label>

          <label className={`${portalStyles.bsField} ${styles.colSpan2}`}>
            <span className={portalStyles.bsLabel}>Specs (one per line, format: Label: Value)</span>
            <textarea
              value={specs}
              onChange={(event) => setSpecs(event.target.value)}
              className={portalStyles.bsTextarea}
              rows={4}
              placeholder="Controller: ESP32-S3"
            />
          </label>

          <div className={`${portalStyles.bsField} ${styles.colSpan2}`}>
            <span className={portalStyles.bsLabel}>Flags</span>
            <div className={portalStyles.rowActions}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={available} onChange={(event) => setAvailable(event.target.checked)} />
                <span>Available</span>
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={smartComponent} onChange={(event) => setSmartComponent(event.target.checked)} />
                <span>Smart component</span>
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={waitlistOnly} onChange={(event) => setWaitlistOnly(event.target.checked)} />
                <span>Waitlist only</span>
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={requiresCoreUnit} onChange={(event) => setRequiresCoreUnit(event.target.checked)} />
                <span>Requires core unit</span>
              </label>
            </div>
          </div>
        </div>
      </section>

      <section className={portalStyles.panel}>
        <h3 className={portalStyles.panelTitle}>
          <FiImage aria-hidden="true" />
          <span>Product image</span>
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
                alt="Product preview"
                width={520}
                height={300}
                unoptimized
                className={styles.imageThumbImg}
              />
            </div>
            <div className={styles.imageInfo}>
              <p className={styles.imageNameText}>
                {pendingImageFile ? pendingImageFile.name : imageName || 'Product image'}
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

      <section className={portalStyles.panel}>
        <div className={styles.editorHeader}>
          <h3 className={portalStyles.panelTitle} style={{ marginBottom: 0 }}>
            <FiEdit3 aria-hidden="true" />
            <span>Long description</span>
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
                value={longDescription}
                onChange={(value) => setLongDescription(value)}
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
              {longDescription.trim() ? (
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{longDescription}</ReactMarkdown>
              ) : (
                <p className={styles.previewEmpty}>Nothing to preview yet.</p>
              )}
            </div>
          </div>
        )}
      </section>

      <div className={styles.actionBar}>
        <button type="submit" className={portalStyles.bsPrimaryBtn} disabled={busy || uploadBusy}>
          {busy ? 'Saving…' : mode === 'create' ? 'Create product' : 'Save changes'}
        </button>
        {mode === 'edit' && onDelete ? (
          <button
            type="button"
            className={`${portalStyles.bsSecondaryBtn} ${styles.dangerButton}`}
            disabled={busy || uploadBusy}
            onClick={() => onDelete()}
          >
            <FiTrash2 aria-hidden="true" />
            <span>Delete product</span>
          </button>
        ) : null}
      </div>
    </form>
  );
}