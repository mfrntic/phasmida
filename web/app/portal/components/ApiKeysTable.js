'use client';

import { useState } from 'react';
import { FiCheck, FiCopy } from 'react-icons/fi';
import styles from '../portal.module.css';

function formatDate(value) {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString();
  } catch {
    return String(value);
  }
}

export default function ApiKeysTable({
  items,
  isLoading = false,
  emptyText = 'No API keys.',
  showOwner = false,
  resolveOwner,
  onRevoke,
}) {
  const [copiedField, setCopiedField] = useState(null);

  async function copyApiKey(value, fieldKey) {
    if (!value || !navigator?.clipboard?.writeText) {
      return;
    }

    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldKey);
      window.setTimeout(() => {
        setCopiedField((current) => (current === fieldKey ? null : current));
      }, 1500);
    } catch {
      setCopiedField(null);
    }
  }

  const columnCount = showOwner ? 6 : 5;

  return (
    <table className={styles.table} style={{ width: '100%' }}>
      <thead>
        <tr>
          <th>API Key</th>
          <th>Linked Device</th>
          {showOwner ? <th>Owner</th> : null}
          <th>Status</th>
          <th>Created</th>
          <th style={{ textAlign: 'right' }}>Actions</th>
        </tr>
      </thead>
      <tbody>
        {isLoading ? (
          <tr>
            <td colSpan={columnCount} style={{ textAlign: 'center', padding: 24, opacity: 0.7 }}>
              Loading API keys…
            </td>
          </tr>
        ) : null}

        {!isLoading && items.length === 0 ? (
          <tr>
            <td colSpan={columnCount} style={{ textAlign: 'center', padding: 24, opacity: 0.7 }}>
              {emptyText}
            </td>
          </tr>
        ) : null}

        {!isLoading && items.map((item) => (
          <tr key={item.id}>
            <td>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, maxWidth: '100%' }}>
                <span
                  className={`${styles.tableMonoCell} ${styles.tableMacValue}`}
                  style={{ display: 'inline-block', maxWidth: '100%' }}
                  title={item.api_key || '—'}
                >
                  {item.api_key || '—'}
                </span>
                <button
                  type="button"
                  className={styles.tableMacCopyButton}
                  disabled={!item.api_key}
                  onClick={() => copyApiKey(item.api_key, `api-key-${item.id}`)}
                  aria-label={copiedField === `api-key-${item.id}` ? 'Copied API key' : 'Copy API key'}
                >
                  {copiedField === `api-key-${item.id}` ? (
                    <FiCheck aria-hidden="true" />
                  ) : (
                    <FiCopy aria-hidden="true" />
                  )}
                </button>
              </div>
            </td>

            <td>
              {item.bound_device_id ? (
                <div style={{ display: 'grid', gap: 4 }}>
                  <span className={styles.badge} data-status="linked">linked</span>
                  <span title={item.bound_device_id}>
                    {item.bound_device_type || item.bound_device_label || 'Unknown device'}
                  </span>
                </div>
              ) : (
                <span className={styles.badge} data-status="unlinked">unlinked</span>
              )}
            </td>

            {showOwner ? (
              <td>
                {resolveOwner
                  ? resolveOwner(item)
                  : (item.owner_email || (item.owner_user_id ? <code>{item.owner_user_id}</code> : <em>system</em>))}
              </td>
            ) : null}

            <td>
              <span className={styles.badge} data-status={item.status}>{item.status}</span>
            </td>
            <td>{formatDate(item.created_at)}</td>
            <td style={{ textAlign: 'right' }}>
              {item.status === 'active' && onRevoke ? (
                <button type="button" className={styles.ghostButton} onClick={() => onRevoke(item.id)}>Revoke</button>
              ) : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
