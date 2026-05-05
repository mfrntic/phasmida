'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { FiArrowLeft } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../../portal.module.css';
import DeviceTile from '../../devices/DeviceTile';
import { isOnline, relativeTime } from '../utils';
import BiosystemDetailsForm from './BiosystemDetailsForm';

function extractErrorMessage(payload, fallback) {
  if (!payload) return fallback;
  if (payload?.error?.message) return payload.error.message;
  if (payload?.message) return payload.message;
  return fallback;
}

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export default function BiosystemDetailPage() {
  const params = useParams();
  const biosystemId = params?.id;
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const [biosystem, setBiosystem] = useState(null);
  const [attachedDevices, setAttachedDevices] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const loadBiosystemAndDevices = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl || !biosystemId) return;

    setIsLoading(true);
    setError('');

    try {
      const [bsResponse, devResponse] = await Promise.all([
        authedFetch(`${coreApiBaseUrl}/biosystem/${biosystemId}`),
        authedFetch(`${coreApiBaseUrl}/devices/`),
      ]);

      const bsPayload = await parseJsonSafe(bsResponse);
      const devPayload = await parseJsonSafe(devResponse);

      if (!bsResponse.ok) {
        setBiosystem(null);
        setError(extractErrorMessage(bsPayload, 'Failed to load biosystem'));
        return;
      }

      setBiosystem(bsPayload);
      const allDevices = devResponse.ok && Array.isArray(devPayload) ? devPayload : [];
      setAttachedDevices(allDevices.filter((d) => d.biosystem_id === biosystemId));
    } catch {
      setError('Failed to load biosystem');
    } finally {
      setIsLoading(false);
    }
  }, [auth.user, authedFetch, biosystemId, coreApiBaseUrl]);

  useEffect(() => {
    if (!auth.user) return;
    queueMicrotask(() => {
      void loadBiosystemAndDevices();
    });
  }, [auth.user, loadBiosystemAndDevices]);

  if (auth.isLoading || isLoading) {
    return <p className={styles.message}>Loading biosystem...</p>;
  }

  if (!biosystem) {
    return (
      <>
        <h2 className={styles.heading}>Biosystem not found</h2>
        {error ? <p className={styles.subheading}>{error}</p> : null}
        <Link href="/portal/biosystems" className={styles.linkChip}>
          <FiArrowLeft aria-hidden="true" /> Back to biosystems
        </Link>
      </>
    );
  }

  const speciesBadges = String(biosystem.species || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const parenMatch = part.match(/^([^()]+)\(([^)]+)\)$/);
      if (parenMatch) {
        return {
          key: part,
          latin: parenMatch[1].trim(),
          common: parenMatch[2].trim(),
        };
      }

      const dashParts = part.split(' - ').map((p) => p.trim()).filter(Boolean);
      if (dashParts.length === 2) {
        return {
          key: part,
          latin: dashParts[0],
          common: dashParts[1],
        };
      }

      return {
        key: part,
        latin: part,
        common: '',
      };
    });

  return (
    <div className={styles.dashboard}>
      <Link href="/portal/biosystems" className={`${styles.linkChip} ${styles.backLink}`}>
        <FiArrowLeft aria-hidden="true" /> Back to biosystems
      </Link>

      <section className={`${styles.activeHeader} ${styles.biosystemHeader}`}>
        <div>
          <h3 className={styles.activeTitle}>{biosystem.label || biosystem.name}</h3>
          {biosystem.description ? (
            <p className={styles.activeSub}>{biosystem.description}</p>
          ) : null}
        </div>
        {speciesBadges.length > 0 ? (
          <div className={styles.activeChips}>
            {speciesBadges.map((species) => (
              <span key={species.key} className={styles.activeSpeciesBadge}>
                <span className={styles.speciesLatin}>{species.latin}</span>
                {species.common ? <span className={styles.speciesCommon}>{species.common}</span> : null}
              </span>
            ))}
          </div>
        ) : null}
      </section>

      {error ? <p className={styles.message}>{error}</p> : null}

      <BiosystemDetailsForm
        biosystem={biosystem}
        onSaved={(updated) => setBiosystem((prev) => ({ ...prev, ...updated }))}
      />

      <section className={styles.attachedDevicesSection}>
        <h2 className={styles.attachedDevicesTitle}>Attached Devices</h2>
        {attachedDevices.length === 0 ? (
          <div className={styles.noDataState}>
            <p className={styles.noDataStateTitle}>No devices assigned</p>
            <p className={styles.noDataStateSub}>Pair a device and assign it to this biosystem.</p>
          </div>
        ) : (
          <div className={styles.deviceTiles}>
            {attachedDevices.map((d) => (
              <DeviceTile
                key={d.id}
                device={d}
                biosystemMap={{ [biosystem.id]: biosystem }}
                isOnline={isOnline}
                relativeTime={relativeTime}
              />
            ))}
          </div>
        )}
      </section>

    </div>
  );
}
