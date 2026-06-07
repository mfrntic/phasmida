'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FiArrowLeft } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import Spinner from '../../components/Spinner';
import styles from '../../portal.module.css';
import BiosystemDetailsForm from '../[id]/BiosystemDetailsForm';

function parseJsonSafe(response) {
  return response.json().catch(() => null);
}

function extractErrorMessage(payload, fallback) {
  if (!payload) return fallback;
  if (payload?.error?.message) return payload.error.message;
  if (payload?.message) return payload.message;
  return fallback;
}

function getBiosystemId(value) {
  return value?.id ?? value?._id ?? null;
}

export default function NewBiosystemPage() {
  const auth = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();
  const [prefill, setPrefill] = useState(null);
  const [parentOptions, setParentOptions] = useState([]);
  const [error, setError] = useState('');

  const deriveFromId = useMemo(() => searchParams.get('deriveFrom') || '', [searchParams]);

  const loadContext = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl) return;
    setError('');

    try {
      const listResponse = await authedFetch(`${coreApiBaseUrl}/biosystem/`);
      const listPayload = await parseJsonSafe(listResponse);
      if (!listResponse.ok) {
        setError(extractErrorMessage(listPayload, 'Failed to load biosystems'));
        setPrefill(null);
        setParentOptions([]);
        return;
      }

      const biosystems = listResponse.ok && Array.isArray(listPayload) ? listPayload : [];

      setParentOptions(
        biosystems
          .map((item) => {
            const id = getBiosystemId(item);
            if (!id) return null;
            return {
              id,
              label: item.label || item.name || 'Untitled',
            };
          })
          .filter(Boolean)
      );

      if (!deriveFromId) {
        setPrefill(null);
        return;
      }

      const parentResponse = await authedFetch(`${coreApiBaseUrl}/biosystem/${encodeURIComponent(deriveFromId)}`);
      const parentPayload = await parseJsonSafe(parentResponse);
      if (!parentResponse.ok || !parentPayload) {
        setError(extractErrorMessage(parentPayload, 'Parent biosystem not found for derive flow.'));
        setPrefill(null);
        return;
      }

      const parent = parentPayload;
      const parentId = getBiosystemId(parent);
      if (!parentId) {
        setError('Parent biosystem is missing an id.');
        setPrefill(null);
        return;
      }
      const parentLabel = parent.label || parent.name || 'Biosystem';
      const parentLevel = Array.isArray(parent.ancestors) ? parent.ancestors.length + 1 : 1;
      const childLevel = parentLevel + 1;
      const siblingOrdinal = biosystems
        .filter((item) => String(item?.parent_id || '') === String(parentId))
        .length + 1;
      const lineageTag = `H${childLevel}-${siblingOrdinal}`;

      setPrefill({
        label: `${parentLabel} [${lineageTag}]`,
        parent_id: parentId,
        derived_at: new Date().toISOString(),
        derivation_note: '',
        species: parent.species || '',
        biosystem_type: parent.biosystem_type || '',
        description: parent.description || '',
        targets: Array.isArray(parent.targets) ? parent.targets : [],
        _showLineageFields: true,
      });
    } catch {
      setError('Failed to load biosystem context');
    }
  }, [auth.user, authedFetch, coreApiBaseUrl, deriveFromId]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadContext();
    });
  }, [loadContext]);

  if (auth.isLoading) {
    return <Spinner />;
  }

  return (
    <div className={styles.dashboard}>
      <Link href="/portal/biosystems" className={`${styles.linkChip} ${styles.backLink}`}>
        <FiArrowLeft aria-hidden="true" /> Back to biosystems
      </Link>

      <section className={`${styles.activeHeader} ${styles.biosystemHeader}`}>
        <div>
          <h3 className={styles.activeTitle}>New Biosystem</h3>
          <p className={styles.activeSub}>
            {deriveFromId
              ? 'Derive a new child biosystem from the selected parent. Inherited values are prefilled and lineage stays attached to the parent.'
              : 'Create the biosystem shell now. Sensors and devices can be attached later from the detail page.'}
          </p>
        </div>
        <div className={styles.activeChips}>
          <span className={styles.activeSpeciesBadge}>
            <span className={styles.speciesLatin}>Draft</span>
          </span>
        </div>
      </section>

      {error ? <p className={styles.message}>{error}</p> : null}

      <BiosystemDetailsForm
        biosystem={prefill}
        mode="create"
        parentOptions={parentOptions}
        showLineageFields={Boolean(prefill?._showLineageFields)}
        lineageBanner={deriveFromId && prefill?._showLineageFields ? 'Derived from selected parent biosystem. Label suffix uses hierarchy level and sibling order (format: Hx-y). Type, species, targets and defaults are prefilled from parent.' : ''}
        onSaved={(created) => {
          if (created?.id) {
            router.replace(`/portal/biosystems/${created.id}`);
          }
        }}
        onCancel={() => router.push('/portal/biosystems')}
      />
    </div>
  );
}