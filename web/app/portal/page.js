'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FiArrowRight, FiCheck, FiCpu, FiFeather, FiLink2 } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import portalStyles from './portal.module.css';
import styles from './setup-guide.module.css';
import Spinner from './components/Spinner';
import ClaimDeviceModal from './components/ClaimDeviceModal';
import BiosystemDetailsForm from './biosystems/[id]/BiosystemDetailsForm';
import { extractErrorMessage, parseJsonSafe } from './utils/api';

/*
 * The portal entry point. Once the user has a biosystem with a device in it,
 * this page simply forwards to the Biosystems list, the real home screen. Until then it is a step-by-step guide: create the biosystem, pair
 * the device, put the device in the biosystem.
 */

function deviceName(device) {
  return device?.label || device?.device_type || device?.mac_address || 'Device';
}

function StepMarker({ state, number }) {
  return (
    <span className={`${styles.marker} ${styles[`marker_${state}`]}`} aria-hidden="true">
      {state === 'done' ? <FiCheck /> : number}
    </span>
  );
}

export default function PortalSetupPage() {
  const router = useRouter();
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const [biosystems, setBiosystems] = useState([]);
  const [devices, setDevices] = useState([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [error, setError] = useState('');
  const [showClaimModal, setShowClaimModal] = useState(false);
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [assigningDeviceId, setAssigningDeviceId] = useState('');
  const [targetBiosystemId, setTargetBiosystemId] = useState('');

  const loadState = useCallback(async () => {
    if (!auth.user || !coreApiBaseUrl) return null;
    try {
      const [bsRes, devRes] = await Promise.all([
        authedFetch(`${coreApiBaseUrl}/biosystem/`),
        authedFetch(`${coreApiBaseUrl}/devices/`),
      ]);
      const [bsPayload, devPayload] = await Promise.all([parseJsonSafe(bsRes), parseJsonSafe(devRes)]);
      const bsList = bsRes.ok && Array.isArray(bsPayload) ? bsPayload : [];
      const devList = devRes.ok && Array.isArray(devPayload) ? devPayload : [];
      setBiosystems(bsList);
      setDevices(devList);
      setError(!bsRes.ok && !devRes.ok ? 'Could not load your setup. Please refresh the page.' : '');
      return { bsList, devList };
    } catch {
      setError('Could not load your setup. Please refresh the page.');
      return null;
    } finally {
      setHasLoaded(true);
    }
  }, [auth.user, authedFetch, coreApiBaseUrl]);

  // Set up already? Go straight to the biosystem(s).
  useEffect(() => {
    if (!auth.user) return;
    let cancelled = false;
    queueMicrotask(async () => {
      const state = await loadState();
      if (cancelled || !state) return;
      const { bsList, devList } = state;
      const isSetUp = bsList.length > 0 && devList.some((d) => d.biosystem_id);
      if (!isSetUp) return;
      setIsRedirecting(true);
      router.replace('/portal/biosystems');
    });
    return () => { cancelled = true; };
  }, [auth.user, loadState, router]);

  const handleClaim = useCallback(async (pairingCode) => {
    if (!coreApiBaseUrl) return;
    setIsClaiming(true);
    setClaimError('');
    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pairing_code: pairingCode }),
      });
      const payload = await parseJsonSafe(response);
      if (!response.ok) {
        setClaimError(extractErrorMessage(payload, 'Failed to pair device'));
        return;
      }
      setShowClaimModal(false);
      await loadState();
    } catch {
      setClaimError('Failed to pair device');
    } finally {
      setIsClaiming(false);
    }
  }, [authedFetch, coreApiBaseUrl, loadState]);

  const handleAssign = useCallback(async (deviceId, biosystemId) => {
    if (!coreApiBaseUrl || !deviceId || !biosystemId) return;
    setAssigningDeviceId(deviceId);
    setError('');
    try {
      const response = await authedFetch(`${coreApiBaseUrl}/biosystem/${biosystemId}/devices`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_id: deviceId }),
      });
      const payload = await parseJsonSafe(response);
      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Failed to add the device to the biosystem'));
        return;
      }
      setIsRedirecting(true);
      router.push(`/portal/biosystems/${biosystemId}`);
    } catch {
      setError('Failed to add the device to the biosystem');
    } finally {
      setAssigningDeviceId('');
    }
  }, [authedFetch, coreApiBaseUrl, router]);

  const hasBiosystem = biosystems.length > 0;
  const hasDevice = devices.length > 0;
  const unassignedDevices = useMemo(() => devices.filter((d) => !d.biosystem_id), [devices]);
  const chosenBiosystemId = targetBiosystemId || String(biosystems[0]?.id || '');
  const chosenBiosystem = biosystems.find((b) => String(b.id) === chosenBiosystemId) || null;

  const currentStep = !hasBiosystem ? 1 : !hasDevice ? 2 : 3;
  const stepState = (n) => (n < currentStep ? 'done' : n === currentStep ? 'current' : 'upcoming');

  if (auth.isLoading || !hasLoaded || isRedirecting) {
    return <div className={styles.loading}><Spinner /></div>;
  }

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <p className={styles.eyebrow}>Welcome to Phasmida</p>
        <h1 className={styles.title}>Let&apos;s set up your first biosystem</h1>
        <p className={styles.lead}>
          Three short steps and your terrarium is live: readings, alerts and lighting all in one place.
        </p>
        <ol className={styles.progress} aria-label="Setup progress">
          {['Create biosystem', 'Pair device', 'Connect them'].map((label, i) => (
            <li key={label} className={`${styles.progressItem} ${styles[`progress_${stepState(i + 1)}`]}`}>
              <StepMarker state={stepState(i + 1)} number={i + 1} />
              <span>{label}</span>
            </li>
          ))}
        </ol>
      </header>

      {error ? <p className={portalStyles.message}>{error}</p> : null}

      <ol className={styles.steps}>
        {/* Step 1: create the biosystem */}
        <li className={`${styles.step} ${styles[`step_${stepState(1)}`]}`} aria-current={currentStep === 1 ? 'step' : undefined}>
          <div className={styles.stepHead}>
            <StepMarker state={stepState(1)} number={1} />
            <div className={styles.stepCopy}>
              <h2 className={styles.stepTitle}><FiFeather aria-hidden="true" /> Create your biosystem</h2>
              <p className={styles.stepText}>
                {hasBiosystem
                  ? <>Done: <strong>{biosystems[0].label || biosystems[0].name}</strong>.</>
                  : 'A biosystem is one habitat: a terrarium, a culture box, a rack. Give it a name and tell us what lives in it.'}
              </p>
            </div>
          </div>
          {currentStep === 1 ? (
            <div className={styles.stepBody}>
              <BiosystemDetailsForm
                biosystem={null}
                mode="create"
                parentOptions={[]}
                onSaved={() => { void loadState(); }}
              />
            </div>
          ) : null}
        </li>

        {/* Step 2: pair the device */}
        <li className={`${styles.step} ${styles[`step_${stepState(2)}`]}`} aria-current={currentStep === 2 ? 'step' : undefined}>
          <div className={styles.stepHead}>
            <StepMarker state={stepState(2)} number={2} />
            <div className={styles.stepCopy}>
              <h2 className={styles.stepTitle}><FiCpu aria-hidden="true" /> Pair your device</h2>
              <p className={styles.stepText}>
                {hasDevice
                  ? <>Done: <strong>{deviceName(devices[0])}</strong>{devices.length > 1 ? ` and ${devices.length - 1} more` : ''}.</>
                  : 'Plug the device in and let it connect to Wi-Fi. Then scan its QR code or type its pairing code to link it to your account.'}
              </p>
            </div>
          </div>
          {currentStep === 2 ? (
            <div className={styles.stepBody}>
              <button
                type="button"
                className={portalStyles.primaryButton}
                onClick={() => { setClaimError(''); setShowClaimModal(true); }}
              >
                <FiLink2 aria-hidden="true" /> Pair a device
              </button>
            </div>
          ) : null}
        </li>

        {/* Step 3: put the device in the biosystem */}
        <li className={`${styles.step} ${styles[`step_${stepState(3)}`]}`} aria-current={currentStep === 3 ? 'step' : undefined}>
          <div className={styles.stepHead}>
            <StepMarker state={stepState(3)} number={3} />
            <div className={styles.stepCopy}>
              <h2 className={styles.stepTitle}><FiArrowRight aria-hidden="true" /> Connect the device to the biosystem</h2>
              <p className={styles.stepText}>
                Its readings, alerts and light then show up in the biosystem. The device page guides you through the light strip and clock afterwards.
              </p>
            </div>
          </div>
          {currentStep === 3 ? (
            <div className={styles.stepBody}>
              {biosystems.length > 1 ? (
                <label className={styles.selectLabel}>
                  Biosystem
                  <select
                    className={portalStyles.bsSelect}
                    value={chosenBiosystemId}
                    onChange={(e) => setTargetBiosystemId(e.target.value)}
                  >
                    {biosystems.map((b) => (
                      <option key={b.id} value={String(b.id)}>{b.label || b.name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
              <ul className={styles.deviceList}>
                {unassignedDevices.map((d) => (
                  <li key={d.id} className={styles.deviceRow}>
                    <span className={styles.deviceName}>
                      <FiCpu aria-hidden="true" /> {deviceName(d)}
                    </span>
                    <button
                      type="button"
                      className={portalStyles.primaryButton}
                      onClick={() => { void handleAssign(d.id, chosenBiosystemId); }}
                      disabled={Boolean(assigningDeviceId)}
                    >
                      {assigningDeviceId === d.id
                        ? 'Adding…'
                        : <>Add to {chosenBiosystem?.label || chosenBiosystem?.name || 'biosystem'} <FiArrowRight aria-hidden="true" /></>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </li>
      </ol>

      <p className={styles.footnote}>
        Already have everything? <Link href="/portal/biosystems">Go to your biosystems</Link>
      </p>

      <ClaimDeviceModal
        isOpen={showClaimModal}
        onClose={() => {
          if (isClaiming) return;
          setShowClaimModal(false);
          setClaimError('');
        }}
        onSubmit={(pairingCode) => { void handleClaim(pairingCode); }}
        isSubmitting={isClaiming}
        error={claimError}
        initialPairingCode=""
        pairingCodePreview=""
      />
    </div>
  );
}
