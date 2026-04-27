'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CORE_API_UNAVAILABLE_MESSAGE, verifyEmailWithCoreApi } from '@/lib/core-auth-api';
import { useCoreApiAvailability } from '@/lib/use-core-api-availability';

function VerifyEmailPageContent() {
  const searchParams = useSearchParams();
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);
  const [loading, setLoading] = useState(false);
  const { coreApiAvailable, checkingAvailability, refreshAvailability } = useCoreApiAvailability();

  const token = searchParams.get('token') || '';

  async function onVerify() {
    setLoading(true);
    setError(null);
    setSuccessMessage(null);

    if (!coreApiAvailable) {
      setError({
        code: 'SERVICE_UNAVAILABLE',
        message: CORE_API_UNAVAILABLE_MESSAGE,
      });
      setLoading(false);
      return;
    }

    try {
      const result = await verifyEmailWithCoreApi(token);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setSuccessMessage('Email verified successfully. You can now login.');
    } catch {
      setError({
        code: 'UNKNOWN_ERROR',
        message: 'Unexpected error occurred. Please try again.',
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 480, margin: '3rem auto', padding: '0 1rem' }}>
      <h1>Verify Email</h1>
      <p>Verify your email token.</p>

      {!coreApiAvailable ? (
        <p role="status" style={{ color: '#8b3a3a', marginBottom: 12 }}>
          {CORE_API_UNAVAILABLE_MESSAGE}
        </p>
      ) : null}

      {!coreApiAvailable ? (
        <button type="button" onClick={refreshAvailability} disabled={checkingAvailability} style={{ marginBottom: 12 }}>
          {checkingAvailability ? 'Checking Smart Cloud...' : 'Retry connection'}
        </button>
      ) : null}

      <label style={{ display: 'grid', gap: 8 }}>
        Token
        <input type="text" value={token} readOnly style={{ width: '100%' }} />
      </label>

      <button type="button" onClick={onVerify} disabled={loading || !token || !coreApiAvailable} style={{ marginTop: 12 }}>
        {loading ? 'Verifying...' : 'Verify Email'}
      </button>

      {error ? (
        <p role="alert" style={{ color: 'crimson' }}>
          {error.message}
        </p>
      ) : null}

      {successMessage ? (
        <p role="status" style={{ color: 'green' }}>
          {successMessage}
        </p>
      ) : null}
    </main>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<main style={{ maxWidth: 480, margin: '3rem auto', padding: '0 1rem' }}>Loading...</main>}>
      <VerifyEmailPageContent />
    </Suspense>
  );
}
