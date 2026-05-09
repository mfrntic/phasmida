'use client';

import { markdown } from '@codemirror/lang-markdown';
import { EditorView } from '@codemirror/view';
import CodeMirror from '@uiw/react-codemirror';
import Image from 'next/image';
import { useMemo, useRef, useState } from 'react';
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

const MAX_PRODUCT_IMAGES = 10;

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
  const normalizedImages = Array.isArray(initialProduct?.images)
    ? initialProduct.images
      .map((entry) => ({
        url: String(entry?.url || entry?.image || '').trim(),
        name: String(entry?.name || entry?.imageName || '').trim(),
      }))
      .filter((entry) => entry.url)
      .slice(0, MAX_PRODUCT_IMAGES)
    : [];
  const fallbackImage = String(initialProduct?.image || '').trim();

  if (!initialProduct) {
    return {
      name: '',
      sku: '',
      category: categories?.[0] || 'smart-components',
      productLine: productLines?.[0] || 'smart-cloud',
      productGroup: '',
      sortOrder: 0,
      price: 0,
      currency: 'EUR',
      description: '',
      longDescription: '',
      bullets: '',
      specs: '',
      sensors: '',
      compatibleSkus: [],
      available: true,
      smartComponent: true,
      waitlistOnly: false,
      requiresCoreUnit: false,
      images: [],
    };
  }

  const images = normalizedImages.length > 0
    ? normalizedImages
    : (fallbackImage ? [{ url: fallbackImage, name: String(initialProduct?.imageName || '').trim() }] : []);

  return {
    name: initialProduct.name || '',
    sku: initialProduct.sku || '',
    category: initialProduct.category || categories?.[0] || 'smart-components',
    productLine: initialProduct.productLine || productLines?.[0] || 'smart-cloud',
    productGroup: initialProduct.productGroup || '',
    sortOrder: Number(initialProduct.sortOrder || 0),
    price: Number(initialProduct.price || 0),
    currency: initialProduct.currency || 'EUR',
    description: initialProduct.description || '',
    longDescription: initialProduct.longDescription || '',
    bullets: Array.isArray(initialProduct.bullets) ? initialProduct.bullets.join('\n') : '',
    specs: specsToTextareaValue(initialProduct.specs),
    sensors: Array.isArray(initialProduct.sensors) ? initialProduct.sensors.join(', ') : '',
    compatibleSkus: Array.isArray(initialProduct.compatibleSkus) ? initialProduct.compatibleSkus : [],
    available: Boolean(initialProduct.available),
    smartComponent: Boolean(initialProduct.smartComponent),
    waitlistOnly: Boolean(initialProduct.waitlistOnly),
    requiresCoreUnit: Boolean(initialProduct.requiresCoreUnit),
    images,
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
  skuOptions = [],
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
  const [sortOrder] = useState(initialValues.sortOrder);
  const [price, setPrice] = useState(initialValues.price);
  const [description, setDescription] = useState(initialValues.description);
  const [longDescription, setLongDescription] = useState(initialValues.longDescription);
  const [bullets, setBullets] = useState(initialValues.bullets);
  const [specs, setSpecs] = useState(initialValues.specs);
  const [sensors, setSensors] = useState(initialValues.sensors);
  const [compatibleSkus, setCompatibleSkus] = useState(initialValues.compatibleSkus);
  const [compatibleSkuInput, setCompatibleSkuInput] = useState('');
  const initialAvailable = Boolean(initialValues.available);
  const initialWaitlistOnly = Boolean(initialValues.waitlistOnly) && !initialAvailable;
  const [available, setAvailable] = useState(initialAvailable);
  const [smartComponent, setSmartComponent] = useState(initialValues.smartComponent);
  const [waitlistOnly, setWaitlistOnly] = useState(initialWaitlistOnly);
  const [requiresCoreUnit, setRequiresCoreUnit] = useState(initialValues.requiresCoreUnit);
  const [images, setImages] = useState(initialValues.images);
  const [editorTab, setEditorTab] = useState('write');
  const [dragActive, setDragActive] = useState(false);
  const [contentTab, setContentTab] = useState('description');

  const fileInputRef = useRef(null);
  const editorViewRef = useRef(null);
  const { isDark } = useTheme();
  const markdownExtensions = useMemo(() => [markdown(), editorTheme, EditorView.lineWrapping], []);

  function buildSavePayload(nextImages = images) {
    const primaryImage = nextImages[0] || null;
    return {
      name,
      sku,
      category,
      productLine,
      productGroup,
      sortOrder: Number(sortOrder),
      price: Number(price),
      currency: 'EUR',
      description,
      longDescription,
      bullets: parseLines(bullets),
      specs: parseSpecs(specs),
      sensors: parseCommaList(sensors),
      compatibleSkus,
      available,
      smartComponent,
      waitlistOnly,
      requiresCoreUnit,
      images: nextImages,
      image: primaryImage?.url || null,
      imageName: primaryImage?.name || null,
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    await onSave(buildSavePayload(images));
  }

  async function uploadImageFile(file) {
    if (!file) return;
    if (images.length >= MAX_PRODUCT_IMAGES) return;

    const result = await onUploadImage(file);
    if (!result) return;

    const uploadedUrl = String(result.image_url || '').trim();
    if (!uploadedUrl) return;

    const uploadedName = String(result.image_name || file.name || '').trim();
    setImages((current) => [...current, { url: uploadedUrl, name: uploadedName }].slice(0, MAX_PRODUCT_IMAGES));
  }

  function handleSelectImage(event) {
    const file = event.target.files?.[0];
    void uploadImageFile(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleRemoveImageAt(index) {
    if (busy || uploadBusy) return;
    const existing = images[index];
    if (!existing) return;

    const confirmed = window.confirm('Obrisati ovu sliku?');
    if (!confirmed) return;

    const nextImages = images.filter((_, currentIndex) => currentIndex !== index);

    if (mode === 'edit') {
      const saveResult = await onSave(buildSavePayload(nextImages));
      if (saveResult === false) return;
    }

    setImages(nextImages);
  }

  function openFilePicker() {
    fileInputRef.current?.click();
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) {
      void uploadImageFile(file);
    }
  }

  function handleAvailableChange(event) {
    const checked = event.target.checked;
    setAvailable(checked);
    if (checked) {
      setWaitlistOnly(false);
    }
  }

  function handleWaitlistOnlyChange(event) {
    const checked = event.target.checked;
    setWaitlistOnly(checked);
    if (checked) {
      setAvailable(false);
    }
  }

  function addCompatibleSku(rawValue) {
    const normalized = String(rawValue || '').trim().toUpperCase();
    if (!normalized) return;
    setCompatibleSkus((current) => {
      if (current.includes(normalized)) return current;
      return [...current, normalized];
    });
    setCompatibleSkuInput('');
  }

  function removeCompatibleSku(value) {
    setCompatibleSkus((current) => current.filter((entry) => entry !== value));
  }

  function handleCompatibleSkuKeyDown(event) {
    if (event.key !== 'Enter' && event.key !== ',') {
      return;
    }

    event.preventDefault();
    addCompatibleSku(compatibleSkuInput);
  }

  const canAddMoreImages = images.length < MAX_PRODUCT_IMAGES;
  const compatibleSkuSuggestions = skuOptions
    .map((entry) => {
      if (typeof entry === 'string') {
        const optionSku = String(entry || '').trim().toUpperCase();
        if (!optionSku) return null;
        return { sku: optionSku, name: '' };
      }

      const optionSku = String(entry?.sku || '').trim().toUpperCase();
      if (!optionSku) return null;
      return {
        sku: optionSku,
        name: String(entry?.name || '').trim(),
      };
    })
    .filter((entry) => entry && entry.sku !== sku && !compatibleSkus.includes(entry.sku));
  const compatibleSkuSuggestionSet = new Set(compatibleSkuSuggestions.map((entry) => entry.sku));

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
            <span className={portalStyles.bsLabel}>Price (EUR)</span>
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

          <div className={`${portalStyles.bsField} ${styles.colSpan2}`}>
            <span className={portalStyles.bsLabel}>Compatible SKUs</span>
            <div className={styles.tagInputWrap}>
              {compatibleSkus.map((sku) => (
                <span key={sku} className={styles.tagChip}>
                  <span>{sku}</span>
                  <button
                    type="button"
                    className={styles.tagChipRemove}
                    onClick={() => removeCompatibleSku(sku)}
                    aria-label={`Remove ${sku}`}
                  >
                    ×
                  </button>
                </span>
              ))}
              <input
                type="text"
                value={compatibleSkuInput}
                onChange={(event) => {
                  const nextValue = String(event.target.value || '').trim().toUpperCase();
                  setCompatibleSkuInput(nextValue);
                  if (compatibleSkuSuggestionSet.has(nextValue)) {
                    addCompatibleSku(nextValue);
                  }
                }}
                onKeyDown={handleCompatibleSkuKeyDown}
                onBlur={() => addCompatibleSku(compatibleSkuInput)}
                list="compatible-sku-suggestions"
                className={styles.tagInputField}
                placeholder="Type SKU and press Enter"
              />
              <datalist id="compatible-sku-suggestions">
                {compatibleSkuSuggestions.map((entry) => (
                  <option
                    key={entry.sku}
                    value={entry.sku}
                    label={entry.name ? `${entry.name} (${entry.sku})` : entry.sku}
                  >
                    {entry.name ? `${entry.name} (${entry.sku})` : entry.sku}
                  </option>
                ))}
              </datalist>
            </div>
          </div>

          <div className={`${portalStyles.bsField} ${styles.colSpan2}`}>
            <span className={portalStyles.bsLabel}>Flags</span>
            <div className={portalStyles.rowActions}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={available} onChange={handleAvailableChange} />
                <span>Available</span>
              </label>
               <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={waitlistOnly} onChange={handleWaitlistOnlyChange} />
                <span>Waitlist only</span>
              </label>
              <label style={{ display: 'inline-flex', marginLeft: 24, alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={requiresCoreUnit} onChange={(event) => setRequiresCoreUnit(event.target.checked)} />
                <span>Requires core unit</span>
              </label>
                           <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={smartComponent} onChange={(event) => setSmartComponent(event.target.checked)} />
                <span>Smart component</span>
              </label>

            </div>
          </div>
        </div>
      </section>

      <section className={portalStyles.panel}>
        <h3 className={portalStyles.panelTitle}>
          <FiEdit3 aria-hidden="true" />
          <span>Product content</span>
        </h3>

        <div className={styles.contentTabs} role="tablist" aria-label="Product content tabs">
          <button
            type="button"
            role="tab"
            aria-selected={contentTab === 'description'}
            className={`${styles.editorTab} ${contentTab === 'description' ? styles.editorTabActive : ''}`}
            onClick={() => setContentTab('description')}
          >
            <span>Short description</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={contentTab === 'sensors'}
            className={`${styles.editorTab} ${contentTab === 'sensors' ? styles.editorTabActive : ''}`}
            onClick={() => setContentTab('sensors')}
          >
            <span>Sensors</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={contentTab === 'bullets'}
            className={`${styles.editorTab} ${contentTab === 'bullets' ? styles.editorTabActive : ''}`}
            onClick={() => setContentTab('bullets')}
          >
            <span>Bullets</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={contentTab === 'specs'}
            className={`${styles.editorTab} ${contentTab === 'specs' ? styles.editorTabActive : ''}`}
            onClick={() => setContentTab('specs')}
          >
            <span>Specs</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={contentTab === 'longDescription'}
            className={`${styles.editorTab} ${contentTab === 'longDescription' ? styles.editorTabActive : ''}`}
            onClick={() => setContentTab('longDescription')}
          >
            <span>Long description</span>
          </button>
        </div>

        {contentTab === 'description' ? (
          <label className={`${portalStyles.bsField} ${styles.contentField}`}>
            <span className={portalStyles.bsLabel}>Short description</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              minLength={10}
              maxLength={1000}
              className={portalStyles.bsTextarea}
              rows={4}
              required
              placeholder="Short product summary"
            />
          </label>
        ) : null}

        {contentTab === 'sensors' ? (
          <label className={`${portalStyles.bsField} ${styles.contentField}`}>
            <span className={portalStyles.bsLabel}>Sensors (comma separated)</span>
            <input
              type="text"
              value={sensors}
              onChange={(event) => setSensors(event.target.value)}
              className={portalStyles.bsInput}
              placeholder="temperature, humidity"
            />
          </label>
        ) : null}

        {contentTab === 'bullets' ? (
          <label className={`${portalStyles.bsField} ${styles.contentField}`}>
            <span className={portalStyles.bsLabel}>Bullets (one per line)</span>
            <textarea
              value={bullets}
              onChange={(event) => setBullets(event.target.value)}
              className={portalStyles.bsTextarea}
              rows={8}
              placeholder="One bullet item per line"
            />
          </label>
        ) : null}

        {contentTab === 'specs' ? (
          <label className={`${portalStyles.bsField} ${styles.contentField}`}>
            <span className={portalStyles.bsLabel}>Specs (one per line, format: Label: Value)</span>
            <textarea
              value={specs}
              onChange={(event) => setSpecs(event.target.value)}
              className={portalStyles.bsTextarea}
              rows={8}
              placeholder="Controller: ESP32-S3"
            />
          </label>
        ) : null}

        {contentTab === 'longDescription' ? (
          <div className={styles.contentField}>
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
          </div>
        ) : null}
      </section>

      <section className={portalStyles.panel}>
        <h3 className={portalStyles.panelTitle}>
          <FiImage aria-hidden="true" />
          <span>Product images</span>
        </h3>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleSelectImage}
          className={styles.hiddenFileInput}
        />

        <div
          role="button"
          tabIndex={0}
          className={`${styles.imageDropBox} ${dragActive ? styles.imageDropBoxActive : ''}`}
          onClick={(event) => {
            const clickTarget = event.target;
            if (clickTarget instanceof HTMLElement && (clickTarget.closest(`.${styles.imageTile}`) || clickTarget.closest('button'))) {
              return;
            }
            if (!canAddMoreImages || uploadBusy || busy) return;
            openFilePicker();
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            if (!canAddMoreImages || uploadBusy || busy) return;
            openFilePicker();
          }}
          onDragOver={(event) => {
            if (!canAddMoreImages || uploadBusy || busy) return;
            event.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          aria-label="Drop or click to add product image"
        >
          <div className={styles.imageDropHeader}>
            <div>
              <p className={styles.imageDropTitle}>Drop image here or click to add</p>
              <p className={styles.imageDropHint}>PNG · JPG · WEBP · GIF · up to 5 MB</p>
            </div>
            <span className={styles.imageCount}>{images.length} / {MAX_PRODUCT_IMAGES}</span>
          </div>

          {images.length > 0 ? (
            <div className={styles.imageTileGrid}>
              {images.map((entry, index) => (
                <div key={`${entry.url}-${index}`} className={styles.imageTile}>
                  <Image
                    src={entry.url}
                    alt={`Product image ${index + 1}`}
                    width={120}
                    height={120}
                    unoptimized
                    className={styles.imageTileImg}
                  />
                  <button
                    type="button"
                    className={styles.imageTileDelete}
                    disabled={uploadBusy || busy}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      void handleRemoveImageAt(index);
                    }}
                    aria-label={`Delete image ${index + 1}`}
                  >
                    <FiTrash2 aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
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