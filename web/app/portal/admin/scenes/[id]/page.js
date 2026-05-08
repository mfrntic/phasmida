'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { FiAlertTriangle, FiArrowLeft } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import Spinner from '../../../components/Spinner';
import PortalModalShell from '../../../components/PortalModalShell';
import { extractErrorMessage, parseJsonSafe } from '../../../utils/api';
import SceneEditorToolbar from '../_components/SceneEditorToolbar';
import SceneCodeEditor from '../_components/SceneCodeEditor';
import SceneOutputPanel from '../_components/SceneOutputPanel';
import styles from '../../../portal.module.css';

const SAMPLE_FIXED_YAML = `version: 1
name: Sunrise Sunset Demo
timezone: Europe/Zagreb
mode: fixed

schedule:
  - at: "06:30"
    set: { color: "#120B18", brightness: 2, fadeMs: 0 }
  - at: "06:40"
    set: { color: "#2A1410", brightness: 7, fadeMs: 600000 }
  - at: "06:50"
    set: { color: "#5C2F18", brightness: 16, fadeMs: 600000 }
  - at: "07:00"
    set: { color: "#A35A1F", brightness: 31, fadeMs: 600000 }
  - at: "07:10"
    set: { color: "#FFD7A8", brightness: 52, fadeMs: 600000 }
  - at: "07:20"
    set: { color: "#FFF3D6", brightness: 74, fadeMs: 600000 }
  - at: "09:00"
    set: { color: "#FFF8EC", brightness: 86, fadeMs: 600000 }
  - at: "18:30"
    set: { color: "#FFD39A", brightness: 67, fadeMs: 600000 }
  - at: "18:40"
    set: { color: "#FFB45C", brightness: 47, fadeMs: 600000 }
  - at: "18:50"
    set: { color: "#9B4D1E", brightness: 28, fadeMs: 600000 }
  - at: "19:00"
    set: { color: "#4D2A3A", brightness: 10, fadeMs: 600000 }
  - at: "22:30"
    set: { color: "#1B2A56", brightness: 3, fadeMs: 600000 }
  - at: "23:30"
    set: { color: "#000000", brightness: 0, fadeMs: 600000 }
`;

const RUNTIME_POLL_INTERVAL_MS = 5000;
const RUNTIME_POLL_COUNT = 6;

function targetDeviceStorageKey(sceneId) {
  return `scene-editor-target-device:${sceneId}`;
}

export default function PortalAdminSceneManagePage() {
  const params = useParams();
  const router = useRouter();
  const sceneId = String(params?.id || '').trim();
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const isAdmin = auth.user?.role === 'admin';

  const [yamlSource, setYamlSource] = useState(SAMPLE_FIXED_YAML);
  const [savedYamlSource, setSavedYamlSource] = useState('');
  const [versions, setVersions] = useState([]);
  const [activeVersion, setActiveVersion] = useState(null);
  const [currentVersion, setCurrentVersion] = useState(null);

  const [devices, setDevices] = useState([]);
  const [targetDeviceId, setTargetDeviceId] = useState('');

  const [logs, setLogs] = useState([]);
  const [runtime, setRuntime] = useState(null);
  const [outputCollapsed, setOutputCollapsed] = useState(false);

  const [sceneMeta, setSceneMeta] = useState(null);
  const [isMetaLoading, setIsMetaLoading] = useState(true);
  const [descDraft, setDescDraft] = useState('');
  const [isSavingDesc, setIsSavingDesc] = useState(false);

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isBuilding, setIsBuilding] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [pageError, setPageError] = useState('');

  const runtimePollRef = useRef(null);
  const playAfterStopHintRef = useRef(false);
  const isStoppingRef = useRef(false);

  const isDirty = yamlSource !== savedYamlSource;

  const appendLog = useCallback((level, text) => {
    setLogs((prev) => [...prev, { ts: new Date(), level, text }].slice(-200));
  }, []);

  const stopRuntimePolling = useCallback(() => {
    if (runtimePollRef.current) {
      clearInterval(runtimePollRef.current);
      runtimePollRef.current = null;
    }
  }, []);

  const fetchRuntimeOnce = useCallback(async (deviceId) => {
    if (!coreApiBaseUrl || !deviceId) return null;
    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${deviceId}/scene-runtime`);
      const payload = await parseJsonSafe(response);
      if (!response.ok) return null;
      return payload;
    } catch {
      return null;
    }
  }, [authedFetch, coreApiBaseUrl]);

  const startRuntimePolling = useCallback((deviceId) => {
    stopRuntimePolling();
    let ticks = 0;
    const tick = async () => {
      ticks += 1;
      const data = await fetchRuntimeOnce(deviceId);
      if (data) {
        setRuntime(data);
        const desired = data.lastDesiredState;
        if (desired) {
          const sent = data.lastSentState;
          const interpolating = sent && (sent.color !== desired.color || sent.brightness !== desired.brightness);
          const tag = interpolating ? ' [interpolating]' : '';
          appendLog('info', `Runtime tick #${ticks}: color=${desired.color || '?'} brightness=${desired.brightness ?? '?'}%${tag}${data.lastError ? ` — error: ${data.lastError}` : ''}`);
        } else if (data.lastError) {
          appendLog('warn', `Runtime tick #${ticks}: ${data.lastError}`);
        }
      }
      if (ticks >= RUNTIME_POLL_COUNT) {
        stopRuntimePolling();
      }
    };
    void tick();
    runtimePollRef.current = setInterval(tick, RUNTIME_POLL_INTERVAL_MS);
  }, [appendLog, fetchRuntimeOnce, stopRuntimePolling]);

  useEffect(() => () => stopRuntimePolling(), [stopRuntimePolling]);

  const loadVersionYaml = useCallback(async (versionNumber) => {
    if (!coreApiBaseUrl || !versionNumber) return null;
    const response = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}/versions/${versionNumber}`);
    const payload = await parseJsonSafe(response);
    if (!response.ok) {
      appendLog('error', extractErrorMessage(payload, `Failed to load version ${versionNumber}`));
      return null;
    }
    return payload;
  }, [appendLog, authedFetch, coreApiBaseUrl, sceneId]);

  const loadVersionsList = useCallback(async () => {
    if (!coreApiBaseUrl) return null;
    const response = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}/versions`);
    const payload = await parseJsonSafe(response);
    if (!response.ok) {
      setPageError(extractErrorMessage(payload, 'Failed to load versions'));
      return null;
    }
    setVersions(Array.isArray(payload?.data) ? payload.data : []);
    setActiveVersion(payload?.activeVersion ?? null);
    // Pick up scene metadata bundled with versions response
    if (payload?.description !== undefined) {
      setDescDraft(payload.description ?? '');
      setSceneMeta((prev) => ({ ...prev, description: payload.description ?? null, name: payload.name ?? '' }));
    }
    return payload;
  }, [authedFetch, coreApiBaseUrl, sceneId]);

  const loadDevices = useCallback(async () => {
    if (!coreApiBaseUrl) return;
    const response = await authedFetch(`${coreApiBaseUrl}/devices/?rgb=enabled`);
    const payload = await parseJsonSafe(response);
    if (!response.ok) {
      appendLog('warn', extractErrorMessage(payload, 'Failed to load RGB devices'));
      return;
    }
    setDevices(Array.isArray(payload) ? payload : []);
  }, [appendLog, authedFetch, coreApiBaseUrl]);

  const loadSceneMeta = useCallback(async () => {
    if (!coreApiBaseUrl) return;
    setIsMetaLoading(true);
    try {
      const response = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}`);
      const payload = await parseJsonSafe(response);
      if (!response.ok) return;
      setSceneMeta(payload);
      setDescDraft(payload?.description ?? '');
    } finally {
      setIsMetaLoading(false);
    }
  }, [authedFetch, coreApiBaseUrl, sceneId]);

  const handleSaveDescription = useCallback(async () => {
    if (!coreApiBaseUrl || isSavingDesc || isMetaLoading) return;
    setIsSavingDesc(true);
    try {
      const response = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}`, {
        method: 'PATCH',
        body: JSON.stringify({ description: descDraft.trim() || null }),
      });
      const payload = await parseJsonSafe(response);
      if (response.ok) {
        setSceneMeta((prev) => ({ ...prev, description: payload?.description ?? null }));
      }
    } finally {
      setIsSavingDesc(false);
    }
  }, [authedFetch, coreApiBaseUrl, descDraft, isMetaLoading, isSavingDesc, sceneId]);

  useEffect(() => {
    if (!isAdmin || !sceneId) return undefined;

    let cancelled = false;
    (async () => {
      setIsInitialLoading(true);
      setPageError('');

      const versionsPayload = await loadVersionsList();
      // loadVersionsList already sets descDraft from bundled metadata; mark meta as loaded
      setIsMetaLoading(false);
      await Promise.all([loadDevices(), loadSceneMeta()]);

      if (cancelled) return;

      const list = Array.isArray(versionsPayload?.data) ? versionsPayload.data : [];
      const initialVersion = versionsPayload?.activeVersion || list[0]?.version || null;

      if (initialVersion) {
        const versionDoc = await loadVersionYaml(initialVersion);
        if (cancelled) return;
        if (versionDoc?.yamlSource) {
          setYamlSource(versionDoc.yamlSource);
          setSavedYamlSource(versionDoc.yamlSource);
          setCurrentVersion(initialVersion);
          appendLog('info', `Loaded scene v${initialVersion}${initialVersion === versionsPayload.activeVersion ? ' (active)' : ''}`);
        }
      } else {
        setSavedYamlSource('');
        setCurrentVersion(1);
        appendLog('info', 'No versions yet — Build will create v1 from the editor.');
      }

      try {
        const stored = window.localStorage.getItem(targetDeviceStorageKey(sceneId));
        if (stored) setTargetDeviceId(stored);
      } catch {
        // ignore storage errors
      }

      setIsInitialLoading(false);
    })();

    return () => { cancelled = true; };
  }, [appendLog, isAdmin, loadDevices, loadSceneMeta, loadVersionsList, loadVersionYaml, sceneId]);

  useEffect(() => {
    if (!sceneId) return;
    try {
      if (targetDeviceId) {
        window.localStorage.setItem(targetDeviceStorageKey(sceneId), targetDeviceId);
      } else {
        window.localStorage.removeItem(targetDeviceStorageKey(sceneId));
      }
    } catch {
      // ignore storage errors
    }
  }, [sceneId, targetDeviceId]);

  const buildCurrentVersion = useCallback(async () => {
    if (!coreApiBaseUrl) return { ok: false };
    const versionToWrite = currentVersion || 1;

    const response = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}/versions/${versionToWrite}`, {
      method: 'PUT',
      body: JSON.stringify({ yamlSource }),
    });
    const payload = await parseJsonSafe(response);

    if (!response.ok) {
      appendLog('error', extractErrorMessage(payload, `Build failed (v${versionToWrite})`));
      return { ok: false };
    }

    if (payload?.compileStatus === 'ok') {
      appendLog('ok', `Build ok — v${payload.version} compiled.`);
    } else {
      const firstError = payload?.compileErrors?.[0];
      appendLog('error', `Compile failed v${payload?.version}: ${firstError?.message || 'unknown error'}`);
    }

    setSavedYamlSource(yamlSource);
    if (payload?.version) setCurrentVersion(payload.version);
    await loadVersionsList();

    return { ok: payload?.compileStatus === 'ok', version: payload?.version };
  }, [appendLog, authedFetch, coreApiBaseUrl, currentVersion, loadVersionsList, sceneId, yamlSource]);

  const handleBuild = useCallback(async () => {
    if (isBuilding || isPlaying || isStopping) return;
    setIsBuilding(true);
    appendLog('info', `Build started (v${currentVersion ?? 1})…`);
    try {
      await buildCurrentVersion();
    } finally {
      setIsBuilding(false);
    }
  }, [appendLog, buildCurrentVersion, currentVersion, isBuilding, isPlaying, isStopping]);

  const handlePlay = useCallback(async () => {
    if (isBuilding || isPlaying || isStopping) return;
    if (!targetDeviceId) {
      appendLog('error', 'Select a target RGB device first.');
      return;
    }
    setIsPlaying(true);
    appendLog('info', `Play started → device ${targetDeviceId}…`);

    try {
      const buildResult = await buildCurrentVersion();
      if (!buildResult.ok) {
        appendLog('error', 'Aborting Play: build failed.');
        return;
      }

      const versionToActivate = buildResult.version;
      const activateRes = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}/activate-version/${versionToActivate}`, {
        method: 'POST',
      });
      const activatePayload = await parseJsonSafe(activateRes);
      if (!activateRes.ok) {
        appendLog('error', extractErrorMessage(activatePayload, 'Activate failed'));
        return;
      }
      appendLog('ok', `Activated v${versionToActivate}.`);
      setActiveVersion(versionToActivate);

      const assignRes = await authedFetch(`${coreApiBaseUrl}/devices/${targetDeviceId}/scene-assignment`, {
        method: 'POST',
        body: JSON.stringify({ sceneId, sceneVersionPolicy: 'follow_active', enabled: true }),
      });
      const assignPayload = await parseJsonSafe(assignRes);
      if (!assignRes.ok) {
        appendLog('error', extractErrorMessage(assignPayload, 'Assign failed'));
        return;
      }
      appendLog('ok', `Assigned to device ${targetDeviceId}. Polling runtime…`);
      if (playAfterStopHintRef.current) {
        appendLog('info', 'Post-STOP PLAY: forced redispatch path is armed (runtime sent-state was reset).');
        playAfterStopHintRef.current = false;
      }

      startRuntimePolling(targetDeviceId);
    } catch {
      appendLog('error', 'Play failed (network or unknown error).');
    } finally {
      setIsPlaying(false);
    }
  }, [appendLog, authedFetch, buildCurrentVersion, coreApiBaseUrl, isBuilding, isPlaying, isStopping, sceneId, startRuntimePolling, targetDeviceId]);

  const handleStop = useCallback(async () => {
    // Use ref for synchronous guard so rapid clicks before re-render can't race through.
    if (isBuilding || isPlaying || isStoppingRef.current) return;
    if (!targetDeviceId) {
      appendLog('error', 'Select a target RGB device first.');
      return;
    }

    isStoppingRef.current = true;
    setIsStopping(true);
    appendLog('info', `Stopping scene on device ${targetDeviceId}…`);

    const controller = new AbortController();
    const abortTimeout = setTimeout(() => controller.abort(), 8000);

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/devices/${targetDeviceId}/scene-stop`, {
        method: 'POST',
        signal: controller.signal,
      });
      clearTimeout(abortTimeout);
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        appendLog('error', extractErrorMessage(payload, 'Stop failed'));
        return;
      }

      if (payload?.commandDispatched === false) {
        appendLog('warn', payload?.warning || 'Scene disabled, but OFF command was not dispatched.');
      } else {
        appendLog('ok', 'Scene stopped and OFF command dispatched.');
      }
      playAfterStopHintRef.current = true;

      stopRuntimePolling();
      const data = await fetchRuntimeOnce(targetDeviceId);
      if (data) setRuntime(data);
    } catch (err) {
      clearTimeout(abortTimeout);
      if (err?.name === 'AbortError') {
        appendLog('error', 'Stop timed out (8 s). Check network and try again.');
      } else {
        appendLog('error', 'Stop failed (network or unknown error).');
      }
    } finally {
      isStoppingRef.current = false;
      setIsStopping(false);
    }
  }, [appendLog, authedFetch, coreApiBaseUrl, fetchRuntimeOnce, isBuilding, isPlaying, stopRuntimePolling, targetDeviceId]);

  const handleVersionChange = useCallback(async (newVersion) => {
    if (newVersion === currentVersion) return;
    if (isDirty) {
      const proceed = window.confirm('Unsaved changes will be discarded. Switch version anyway?');
      if (!proceed) return;
    }

    appendLog('info', `Switching to v${newVersion}…`);
    const versionDoc = await loadVersionYaml(newVersion);
    if (!versionDoc?.yamlSource) return;

    setYamlSource(versionDoc.yamlSource);
    setSavedYamlSource(versionDoc.yamlSource);
    setCurrentVersion(newVersion);

    if (versionDoc.compileStatus === 'ok') {
      const activateRes = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}/activate-version/${newVersion}`, {
        method: 'POST',
      });
      if (activateRes.ok) {
        setActiveVersion(newVersion);
        appendLog('ok', `Switched to v${newVersion} (active).`);
      } else {
        appendLog('warn', `Loaded v${newVersion} but activation failed.`);
      }
    } else {
      appendLog('warn', `Loaded v${newVersion} (compile status: ${versionDoc.compileStatus}). Not activated.`);
    }

    await loadVersionsList();
  }, [appendLog, authedFetch, coreApiBaseUrl, currentVersion, isDirty, loadVersionYaml, loadVersionsList, sceneId]);

  const handleCreateVersion = useCallback(async () => {
    if (!coreApiBaseUrl) return;
    appendLog('info', 'Creating new version snapshot…');
    const response = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}/versions`, {
      method: 'POST',
      body: JSON.stringify({ yamlSource }),
    });
    const payload = await parseJsonSafe(response);
    if (!response.ok) {
      appendLog('error', extractErrorMessage(payload, 'Failed to create version'));
      return;
    }
    appendLog('ok', `Created v${payload.version} (compile: ${payload.compileStatus}).`);
    setCurrentVersion(payload.version);
    setSavedYamlSource(yamlSource);
    await loadVersionsList();
  }, [appendLog, authedFetch, coreApiBaseUrl, loadVersionsList, sceneId, yamlSource]);

  const handleDeleteScene = useCallback(async () => {
    if (!coreApiBaseUrl || !sceneId || isDeleting) return;

    setIsDeleting(true);
    setPageError('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/scenes/${sceneId}`, {
        method: 'DELETE',
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setPageError(extractErrorMessage(payload, 'Failed to delete scene'));
        return;
      }

      try {
        window.localStorage.removeItem(targetDeviceStorageKey(sceneId));
      } catch {
        // ignore storage errors
      }

      router.push('/portal/admin/scenes');
      router.refresh();
    } catch {
      setPageError('Failed to delete scene');
    } finally {
      setIsDeleting(false);
      setIsDeleteModalOpen(false);
    }
  }, [authedFetch, coreApiBaseUrl, isDeleting, router, sceneId]);

  if (auth.isLoading) return <Spinner />;

  if (!isAdmin) {
    return <p className={styles.message}>This section is available only for admin users.</p>;
  }

  return (
    <div className={styles.sceneEditorShell} >
      <header className={styles.sceneEditorHeader}>
        <div className={styles.sceneEditorHeaderLeft}>
          <Link href="/portal/admin/scenes" className={styles.sceneEditorBackLink}>
            <FiArrowLeft size={14} aria-hidden="true" />
            <span>Scenes</span>
          </Link>
          <h2 className={styles.sceneEditorTitle}>Scene editor</h2>
          <span className={styles.sceneEditorSceneId}>{sceneId || 'n/a'}</span>
        </div>
        <div className={styles.bsFormActions}>
          <button
            type="button"
            className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`}
            onClick={() => setIsDeleteModalOpen(true)}
            disabled={isDeleting || isBuilding || isPlaying || isStopping}
          >
            Delete scene
          </button>
        </div>
        {pageError ? <p className={styles.message}>{pageError}</p> : null}
      </header>

      <div className={styles.sceneEditorDescRow}>
        <textarea
          className={styles.sceneEditorDescTextarea}
          value={descDraft}
          onChange={(e) => setDescDraft(e.target.value)}
          onBlur={handleSaveDescription}
          placeholder={sceneMeta ? 'Add a description for this scene…' : ''}
          maxLength={400}
          rows={2}
          disabled={isSavingDesc || isMetaLoading}
          aria-label="Scene description"
        />
        <button
          type="button"
          className={styles.sceneEditorDescSaveBtn}
          onClick={handleSaveDescription}
          disabled={isSavingDesc || isMetaLoading}
        >
          {isSavingDesc ? 'Saving…' : 'Save'}
        </button>
      </div>

      <SceneEditorToolbar
        isDirty={isDirty}
        isBuilding={isBuilding}
        isPlaying={isPlaying}
        isStopping={isStopping}
        onBuild={handleBuild}
        onPlay={handlePlay}
        onStop={handleStop}
        devices={devices}
        targetDeviceId={targetDeviceId}
        onTargetDeviceChange={setTargetDeviceId}
        versions={versions}
        activeVersion={activeVersion}
        currentVersion={currentVersion}
        onVersionChange={handleVersionChange}
        onCreateVersion={handleCreateVersion}
      />

      <div className={styles.sceneEditorBody}>
        {isInitialLoading ? (
          <div className={styles.sceneEditorLoading}>Loading editor…</div>
        ) : (
          <SceneCodeEditor value={yamlSource} onChange={setYamlSource} />
        )}
      </div>

      <SceneOutputPanel
        logs={logs}
        runtime={runtime}
        onClear={() => setLogs([])}
        collapsed={outputCollapsed}
        onToggleCollapsed={() => setOutputCollapsed((prev) => !prev)}
      />

      <PortalModalShell
        isOpen={isDeleteModalOpen}
        onClose={() => {
          if (!isDeleting) setIsDeleteModalOpen(false);
        }}
        closeDisabled={isDeleting}
        titleId="scene-delete-title"
        kicker="Destructive action"
        title="Delete scene"
        icon={<FiAlertTriangle size={18} aria-hidden="true" />}
        iconToneClassName="rgbVerifyIconError"
        footer={(
          <>
            <button
              type="button"
              className={styles.ghostButton}
              onClick={() => setIsDeleteModalOpen(false)}
              disabled={isDeleting}
            >
              Cancel
            </button>
            <button
              type="button"
              className={`${styles.ghostButton} ${styles.deviceClaimButtonDanger}`}
              onClick={handleDeleteScene}
              disabled={isDeleting}
            >
              {isDeleting ? 'Deleting...' : 'Delete scene'}
            </button>
          </>
        )}
      >
        <p className={styles.deviceConfirmModalText}>
          This will permanently delete this scene together with all its versions, compiled plans, assignments, and runtime state.
        </p>
        <div className={styles.deviceConfirmModalMeta}>
          <span className={styles.deviceConfirmModalMetaLabel}>Scene ID</span>
          <span className={styles.deviceConfirmModalMetaValue}>{sceneId || 'n/a'}</span>
        </div>
        {isDirty ? (
          <p className={styles.message}>Unsaved editor changes will be lost.</p>
        ) : null}
      </PortalModalShell>
    </div>
  );
}
