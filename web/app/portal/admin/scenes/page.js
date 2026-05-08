'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FiLayers } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import Spinner from '../../components/Spinner';
import PortalModalShell from '../../components/PortalModalShell';
import { extractErrorMessage, parseJsonSafe } from '../../utils/api';
import ScenesToolbar from './_components/ScenesToolbar';
import ScenesTable from './_components/ScenesTable';
import styles from '../../portal.module.css';

const scopeFilters = [
  { value: 'all', label: 'All scope' },
  { value: 'global', label: 'Global' },
  { value: 'user', label: 'User' },
];

const statusFilters = [
  { value: 'all', label: 'All status' },
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
];

export default function PortalAdminScenesPage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const isAdmin = auth.user?.role === 'admin';

  const [scenes, setScenes] = useState([]);
  const [query, setQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    description: '',
    timezone: 'Europe/Zagreb',
    scope: 'global',
  });
  const [isCreateMutating, setIsCreateMutating] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [listNotice, setListNotice] = useState('');

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    const trimmedQuery = query.trim();
    if (trimmedQuery) params.set('q', trimmedQuery);
    if (scopeFilter !== 'all') params.set('scope', scopeFilter);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    return params.toString();
  }, [query, scopeFilter, statusFilter]);

  const loadScenes = useCallback(async () => {
    if (!isAdmin || !coreApiBaseUrl) return;

    setIsLoading(true);
    setError('');
    setListNotice('');

    try {
      const adminUrl = `${coreApiBaseUrl}/admin/scenes${queryString ? `?${queryString}` : ''}`;
      const userUrl = `${coreApiBaseUrl}/scenes${queryString ? `?${queryString}` : ''}`;

      let response = await authedFetch(adminUrl);
      let payload = await parseJsonSafe(response);

      if (response.status === 404) {
        response = await authedFetch(userUrl);
        payload = await parseJsonSafe(response);

        if (response.ok) {
          setListNotice('Admin scenes endpoint is not deployed yet. Showing user-scope scenes only.');
        }
      }

      if (!response.ok) {
        setScenes([]);
        setError(extractErrorMessage(payload, 'Failed to load scenes'));
        return;
      }

      if (Array.isArray(payload?.data)) {
        setScenes(payload.data);
      } else if (Array.isArray(payload)) {
        // Backward compatibility for legacy endpoints that return a plain array.
        setScenes(payload);
      } else {
        setScenes([]);
      }
    } catch {
      setScenes([]);
      setError('Failed to load scenes');
    } finally {
      setIsLoading(false);
    }
  }, [authedFetch, coreApiBaseUrl, isAdmin, queryString]);

  useEffect(() => {
    if (!isAdmin) return;

    queueMicrotask(() => {
      void loadScenes();
    });
  }, [isAdmin, loadScenes]);

  async function handleCreate(event) {
    event.preventDefault();
    if (!coreApiBaseUrl) return;

    setIsCreateMutating(true);
    setError('');
    setNotice('');

    try {
      const payload = {
        name: createForm.name.trim(),
        description: createForm.description.trim() || undefined,
        timezone: createForm.timezone.trim(),
        scope: createForm.scope,
      };

      const response = await authedFetch(`${coreApiBaseUrl}/scenes`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(data, 'Failed to create scene'));
        return;
      }

      setCreateForm((prev) => ({ ...prev, name: '', description: '' }));
      setIsCreateModalOpen(false);
      setNotice(`Scene created: ${data?.name || payload.name}`);
      await loadScenes();
    } catch {
      setError('Failed to create scene');
    } finally {
      setIsCreateMutating(false);
    }
  }

  function handleFilterChange(setter, value) {
    setter(value);
  }

  if (auth.isLoading) return <Spinner />;

  if (!isAdmin) {
    return <p className={styles.message}>This section is available only for admin users.</p>;
  }

  return (
    <>
      <h2 className={styles.heading}>All Scenes</h2>
      <p className={styles.subheading}>Registry pregled svih scena i brzi ulaz u uređivanje.</p>

      <p className={styles.sceneAdminBadge}>Admin only</p>

      <ScenesToolbar
        query={query}
        onQueryChange={(value) => handleFilterChange(setQuery, value)}
        scopeFilter={scopeFilter}
        scopeOptions={scopeFilters}
        onScopeChange={(value) => handleFilterChange(setScopeFilter, value)}
        statusFilter={statusFilter}
        statusOptions={statusFilters}
        onStatusChange={(value) => handleFilterChange(setStatusFilter, value)}
        onCreateClick={() => {
          setError('');
          setNotice('');
          setIsCreateModalOpen(true);
        }}
      />

      {error ? <p className={styles.message}>{error}</p> : null}
      {listNotice ? <p className={styles.message}>{listNotice}</p> : null}
      {notice ? <p className={styles.sceneNotice}>{notice}</p> : null}

      <ScenesTable scenes={scenes} isLoading={isLoading} />

      <PortalModalShell
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        closeDisabled={isCreateMutating}
        titleId="scene-create-title"
        kicker="Create"
        title="Create predefined scene"
        icon={<FiLayers size={18} aria-hidden="true" />}
        iconToneClassName="rgbVerifyIconIdle"
      >
        <form onSubmit={handleCreate} className={styles.bsBody}>
          <div className={styles.bsField}>
            <label className={styles.bsLabel} htmlFor="scene-name">Name</label>
            <input
              id="scene-name"
              className={styles.bsInput}
              value={createForm.name}
              onChange={(event) => setCreateForm((prev) => ({ ...prev, name: event.target.value }))}
              placeholder="Simple Day Zagreb"
              maxLength={120}
              disabled={isCreateMutating}
              required
            />
          </div>

          <div className={styles.bsField}>
            <label className={styles.bsLabel} htmlFor="scene-description">Description</label>
            <textarea
              id="scene-description"
              className={styles.bsTextarea}
              value={createForm.description}
              onChange={(event) => setCreateForm((prev) => ({ ...prev, description: event.target.value }))}
              placeholder="Morning to evening fixed lighting profile"
              maxLength={400}
              disabled={isCreateMutating}
              rows={3}
            />
          </div>

          <div className={styles.bsRow2}>
            <div className={styles.bsField}>
              <label className={styles.bsLabel} htmlFor="scene-timezone">Timezone</label>
              <input
                id="scene-timezone"
                className={styles.bsInput}
                value={createForm.timezone}
                onChange={(event) => setCreateForm((prev) => ({ ...prev, timezone: event.target.value }))}
                placeholder="Europe/Zagreb"
                disabled={isCreateMutating}
                required
              />
            </div>

            <div className={styles.bsField}>
              <label className={styles.bsLabel} htmlFor="scene-scope">Scope</label>
              <select
                id="scene-scope"
                className={styles.bsSelect}
                value={createForm.scope}
                onChange={(event) => setCreateForm((prev) => ({ ...prev, scope: event.target.value }))}
                disabled={isCreateMutating}
              >
                <option value="global">global</option>
                <option value="user">user</option>
              </select>
            </div>
          </div>

          <div className={styles.bsFormActions}>
            <button type="button" className={styles.ghostButton} onClick={() => setIsCreateModalOpen(false)} disabled={isCreateMutating}>
              Cancel
            </button>
            <button type="submit" className={styles.bsPrimaryBtn} disabled={isCreateMutating}>
              {isCreateMutating ? 'Creating...' : 'Create Scene'}
            </button>
          </div>
        </form>
      </PortalModalShell>
    </>
  );
}
