'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import styles from '../admin.module.css';

export default function AdminDevicesPage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const [devices, setDevices] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!auth.token) {
      setLoading(false);
      return;
    }

    async function fetchDevices() {
      try {
        const response = await authedFetch('/api/internal/auth/verify');

        if (!response.ok) {
          throw new Error(`API error: ${response.status}`);
        }

        const data = await response.json();
        setDevices(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    fetchDevices();
  }, [auth.token, authedFetch]);

  if (!auth.isAuthenticated) {
    return (
      <>
        <p className={styles.eyebrow}>Devices</p>
        <h2 className={styles.heading}>Not Authenticated</h2>
        <p className={styles.body}>Please log in to access device management.</p>
      </>
    );
  }

  if (loading) {
    return (
      <>
        <p className={styles.eyebrow}>Devices</p>
        <h2 className={styles.heading}>Device Management</h2>
        <p className={styles.body}>Loading devices...</p>
      </>
    );
  }

  if (error) {
    return (
      <>
        <p className={styles.eyebrow}>Devices</p>
        <h2 className={styles.heading}>Device Management</h2>
        <p className={styles.body}>Error loading devices: {error}</p>
      </>
    );
  }

  return (
    <>
      <p className={styles.eyebrow}>Devices</p>
      <h2 className={styles.heading}>Device Management</h2>
      <p className={styles.body}>
        Token-based authentication working correctly.
      </p>
      {devices && (
        <pre className={styles.debug}>
          {JSON.stringify(devices, null, 2)}
        </pre>
      )}
      <p className={styles.body}>
        This page demonstrates:
        <ul>
          <li>Using useAuth() hook to get JWT token</li>
          <li>Using useAuthenticatedFetch() with 401 error handling</li>
          <li>Making API requests with automatic Authorization header</li>
          <li>Automatic redirect to login on token expiration</li>
          <li>Error handling and loading states</li>
        </ul>
      </p>
    </>
  );
}
