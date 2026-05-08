'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import Spinner from '../../../components/Spinner';
import { extractErrorMessage, parseJsonSafe } from '../../../utils/api';
import SceneYamlEditor from '../_components/SceneYamlEditor';
import SceneCompilePanel from '../_components/SceneCompilePanel';
import SceneAssignPanel from '../_components/SceneAssignPanel';
import styles from '../../../portal.module.css';

const SAMPLE_FIXED_YAML = `version: 1
name: Simple Day
timezone: Europe/Zagreb
mode: fixed

schedule:
  - at: "07:00"
    set: { color: "#2A1B10", brightness: 20, fadeMs: 900000 }
  - at: "09:00"
    set: { color: "#FFF0C0", brightness: 220, fadeMs: 1800000 }
  - at: "21:00"
    set: { color: "#000000", brightness: 0, fadeMs: 600000 }
`;

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function toNumberOrNull(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export default function PortalAdminSceneManagePage() {
  const params = useParams();
  const sceneId = String(params?.id || '').trim();
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const isAdmin = auth.user?.role === 'admin';

  const [yamlSource, setYamlSource] = useState(SAMPLE_FIXED_YAML);
  const [compileDate, setCompileDate] = useState(todayIsoDate());
  const [compileVersion, setCompileVersion] = useState('');
  const [activateVersion, setActivateVersion] = useState('');
  const [assignForm, setAssignForm] = useState({
    deviceId: '',
    sceneVersionPolicy: 'follow_active',
    sceneVersion: '',
  });

  const [compiledPlan, setCompiledPlan] = useState(null);
  const [lastVersionResult, setLastVersionResult] = useState(null);
  const [activeVersionResult, setActiveVersionResult] = useState(null);
  const [isSavingVersion, setIsSavingVersion] = useState(false);
  const [isCompiling, setIsCompiling] = useState(false);
  const [isLoadingCompiled, setIsLoadingCompiled] = useState(false);
  const [isActivating, setIsActivating] = useState(false);
  const [isAssigning, setIsAssigning] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const identityVersion = useMemo(() => {
    if (activeVersionResult?.activeVersion) return activeVersionResult.activeVersion;
    if (lastVersionResult?.version) return lastVersionResult.version;
    return 'n/a';
  }, [activeVersionResult, lastVersionResult]);

  async function handleSaveVersion(event) {
    event.preventDefault();
    if (!coreApiBaseUrl) return;

    const source = yamlSource.trim();
    if (!source) {
      setError('YAML source is required');
      return;
    }

    setIsSavingVersion(true);
    setError('');
    setNotice('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}/versions`, {
        method: 'POST',
        body: JSON.stringify({ yamlSource: source }),
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Failed to save scene version'));
        return;
      }

      setLastVersionResult(payload);
      if (payload?.compiledPlan) setCompiledPlan(payload.compiledPlan);
      if (payload?.version) {
        setActivateVersion(String(payload.version));
        setCompileVersion(String(payload.version));
      }
      setNotice(`Saved version ${payload?.version || 'n/a'} (${payload?.compileStatus || 'unknown'})`);
    } catch {
      setError('Failed to save scene version');
    } finally {
      setIsSavingVersion(false);
    }
  }

  async function handleCompile() {
    if (!coreApiBaseUrl) return;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(compileDate)) {
      setError('Date must be in YYYY-MM-DD format');
      return;
    }

    setIsCompiling(true);
    setError('');
    setNotice('');

    try {
      const params = new URLSearchParams({ date: compileDate });
      const version = toNumberOrNull(compileVersion);
      if (version) params.set('version', String(version));

      const response = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}/compile?${params.toString()}`, {
        method: 'POST',
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Compile failed'));
        return;
      }

      setCompiledPlan(payload?.compiledPlan || null);
      setNotice('Compile successful');
    } catch {
      setError('Compile failed');
    } finally {
      setIsCompiling(false);
    }
  }

  async function handleLoadCompiled() {
    if (!coreApiBaseUrl) return;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(compileDate)) {
      setError('Date must be in YYYY-MM-DD format');
      return;
    }

    setIsLoadingCompiled(true);
    setError('');
    setNotice('');

    try {
      const params = new URLSearchParams({ date: compileDate });
      const version = toNumberOrNull(compileVersion);
      if (version) params.set('version', String(version));

      const response = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}/compiled?${params.toString()}`);
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Failed to load compiled plan'));
        return;
      }

      setCompiledPlan(payload?.compiledPlan || null);
      setNotice('Compiled plan loaded');
    } catch {
      setError('Failed to load compiled plan');
    } finally {
      setIsLoadingCompiled(false);
    }
  }

  async function handleActivate() {
    if (!coreApiBaseUrl) return;

    const version = toNumberOrNull(activateVersion);
    if (!version) {
      setError('Version must be a positive integer');
      return;
    }

    setIsActivating(true);
    setError('');
    setNotice('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}/activate-version/${version}`, {
        method: 'POST',
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Failed to activate scene version'));
        return;
      }

      setActiveVersionResult(payload);
      setNotice(`Active version set to ${payload?.activeVersion || version}`);
    } catch {
      setError('Failed to activate scene version');
    } finally {
      setIsActivating(false);
    }
  }

  async function handleAssign(event) {
    event.preventDefault();
    if (!coreApiBaseUrl) return;

    const trimmedDeviceId = assignForm.deviceId.trim();
    if (!/^[a-f\d]{24}$/i.test(trimmedDeviceId)) {
      setError('Device ID must be a valid ObjectId');
      return;
    }

    const payload = {
      sceneId,
      enabled: true,
      sceneVersionPolicy: assignForm.sceneVersionPolicy,
    };

    if (assignForm.sceneVersionPolicy === 'pinned') {
      const version = toNumberOrNull(assignForm.sceneVersion);
      if (!version) {
        setError('sceneVersion is required when policy is pinned');
        return;
      }
      payload.sceneVersion = version;
    }

    setIsAssigning(true);
    setError('');
    setNotice('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${trimmedDeviceId}/scene-assignment`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const body = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(body, 'Failed to assign scene to device'));
        return;
      }

      setNotice(`Scene assigned to device ${trimmedDeviceId}`);
    } catch {
      setError('Failed to assign scene to device');
    } finally {
      setIsAssigning(false);
    }
  }

  if (auth.isLoading) return <Spinner />;

  if (!isAdmin) {
    return <p className={styles.message}>This section is available only for admin users.</p>;
  }

  return (
    <>
      <h2 className={styles.heading}>Manage Scene</h2>
      <p className={styles.subheading}>Scene ID: <span className={styles.sceneMono}>{sceneId || 'n/a'}</span></p>

      <div className={styles.sceneIdentityBar}>
        <p>Current known active version: <strong>{identityVersion}</strong></p>
        <Link href="/portal/admin/scenes" className={styles.ghostButton}>Back to Scene Control</Link>
      </div>

      {error ? <p className={styles.message}>{error}</p> : null}
      {notice ? <p className={styles.sceneNotice}>{notice}</p> : null}

      {lastVersionResult ? (
        <div className={styles.sceneStatusBar}>
          <p>
            Last upload version: <strong>{lastVersionResult.version}</strong>
          </p>
          <p>
            Compile status: <span className={lastVersionResult.compileStatus === 'ok' ? styles.sceneStatusOk : styles.sceneStatusFail}>{lastVersionResult.compileStatus}</span>
          </p>
          {Array.isArray(lastVersionResult.compileErrors) && lastVersionResult.compileErrors.length > 0 ? (
            <pre className={styles.sceneJsonViewer}>{JSON.stringify(lastVersionResult.compileErrors, null, 2)}</pre>
          ) : null}
        </div>
      ) : null}

      <div className={styles.sceneAdminStack}>
        <SceneYamlEditor
          yamlSource={yamlSource}
          isSubmitting={isSavingVersion}
          onChange={setYamlSource}
          onPrefillTemplate={() => setYamlSource(SAMPLE_FIXED_YAML)}
          onSubmit={handleSaveVersion}
        />

        <section className={styles.bsForm}>
          <div className={styles.bsFormHeader}>
            <div className={styles.bsFormHeaderTitle}>
              <p className={styles.bsFormHeaderEyebrow}>Activation</p>
              <h3>Activate scene version</h3>
            </div>
          </div>

          <div className={styles.bsBody}>
            <div className={styles.bsField}>
              <label className={styles.bsLabel} htmlFor="activate-version">Version</label>
              <input
                id="activate-version"
                type="number"
                min="1"
                className={styles.bsInput}
                value={activateVersion}
                onChange={(event) => setActivateVersion(event.target.value)}
                placeholder="1"
                disabled={isActivating}
              />
            </div>
          </div>

          <div className={styles.bsFormActions}>
            <button type="button" className={styles.bsPrimaryBtn} onClick={handleActivate} disabled={isActivating}>
              {isActivating ? 'Activating...' : 'Activate Version'}
            </button>
          </div>
        </section>

        <SceneCompilePanel
          date={compileDate}
          version={compileVersion}
          isCompiling={isCompiling}
          isLoadingCompiled={isLoadingCompiled}
          onDateChange={setCompileDate}
          onVersionChange={setCompileVersion}
          onCompile={handleCompile}
          onLoadCompiled={handleLoadCompiled}
          compiledPlan={compiledPlan}
        />

        <SceneAssignPanel
          form={assignForm}
          isSubmitting={isAssigning}
          onFieldChange={(field, value) => setAssignForm((prev) => ({ ...prev, [field]: value }))}
          onSubmit={handleAssign}
        />
      </div>
    </>
  );
}
