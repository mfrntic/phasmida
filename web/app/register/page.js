'use client';

import { useState } from 'react';
import { CORE_API_UNAVAILABLE_MESSAGE, registerWithCoreApi } from '@/lib/core-auth-api';
import { useCoreApiAvailability } from '@/lib/use-core-api-availability';

export default function RegisterPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);
  const [loading, setLoading] = useState(false);
  const { coreApiAvailable, checkingAvailability, refreshAvailability } = useCoreApiAvailability();

  async function onSubmit(event) {
    event.preventDefault();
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
      const result = await registerWithCoreApi(email, password);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setSuccessMessage('Registration successful. Check your email for verification link.');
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
      <h1>Register</h1>
      <p>Create your Smart Cloud account.</p>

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

      <form onSubmit={onSubmit} style={{ display: 'grid', gap: 12 }}>
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            style={{ width: '100%' }}
          />
        </label>

        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            style={{ width: '100%' }}
          />
        </label>

        <button type="submit" disabled={loading || !coreApiAvailable}>
          {loading ? 'Registering...' : 'Register'}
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
      </form>
    </main>
  );
}
