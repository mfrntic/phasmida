'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { FiArrowLeft } from 'react-icons/fi';
import {
  CORE_API_UNAVAILABLE_MESSAGE,
  loginWithCoreApi,
} from '@/lib/core-auth-api';
import { useAuth } from '@/lib/use-auth';
import { useCoreApiAvailability } from '@/lib/use-core-api-availability';
import Button from '@/app/components/Button';
import styles from './page.module.css';

export default function LoginPage() {
  const router = useRouter();
  const auth = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const { coreApiAvailable, checkingAvailability, refreshAvailability } = useCoreApiAvailability();

  // Check if token expired from URL query parameter
  const tokenExpired = useMemo(() => {
    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      return searchParams.get('expired') === 'true';
    }
    return false;
  }, []);

  // Clean up URL when token is expired
  useEffect(() => {
    if (tokenExpired && typeof window !== 'undefined') {
      window.history.replaceState({}, document.title, '/login');
    }
  }, [tokenExpired]);

  // Redirect already-authenticated users to portal
  useEffect(() => {
    if (!auth.isLoading && auth.isAuthenticated) {
      const searchParams = new URLSearchParams(window.location.search);
      const next = searchParams.get('next');
      router.replace(next && next.startsWith('/') ? next : '/portal');
    }
  }, [auth.isLoading, auth.isAuthenticated, router]);

  async function onSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    if (!coreApiAvailable) {
      setError({
        code: 'SERVICE_UNAVAILABLE',
        message: CORE_API_UNAVAILABLE_MESSAGE,
      });
      setLoading(false);
      return;
    }

    try {
      const result = await loginWithCoreApi(email, password);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      // Extract token and user from response payload
      const token = result.payload?.access_token;
      const user = result.payload?.user;

      if (!token || !user) {
        setError({
          code: 'INVALID_RESPONSE',
          message: 'Server response missing token or user data.',
        });
        return;
      }

      // Save to auth context (token in sessionStorage)
      auth.login(token, user);

      // Redirect to next param or portal
      const searchParams = new URLSearchParams(window.location.search);
      const next = searchParams.get('next');
      router.push(next && next.startsWith('/') ? next : '/portal');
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
    <main className={styles.page}>
      <div className={styles.shell}>
        <section className={styles.brandPanel} aria-label="Phasmida Smart Cloud overview">
          <Link href="/" className={styles.wordmark}>
            <Image src="/phasmida_sticker_new.png" alt="Phasmida logo" width={56} height={56} className={styles.wordmarkImage} priority />
            <span>Phasmida</span>
          </Link>

          <p className={styles.eyebrow}>SMART CLOUD ACCESS</p>
          <h1 className={styles.title}>Sign in to your terrarium workspace.</h1>
          <p className={styles.intro}>
            Access device telemetry, monitor enclosure health, and stay connected to every Smart Cloud deployment from one place.
          </p>

          <div className={styles.featureList}>
            <div className={styles.featureItem}>
              <strong>Real-time overview</strong>
              <span>Readings, status changes, and daily trends without switching between tools.</span>
            </div>
            <div className={styles.featureItem}>
              <strong>Secure account access</strong>
              <span>Email-based authentication tied to the Smart Cloud backend availability.</span>
            </div>
            <div className={styles.featureItem}>
              <strong>Operational clarity</strong>
              <span>Built for monitoring live terrarium environments with minimal friction.</span>
            </div>
          </div>
        </section>

        <section className={styles.formPanel}>
          <div className={styles.formCard}>
            <Link href="/" className={styles.backLink} aria-label="Back to home" title="Back to home">
              <FiArrowLeft aria-hidden="true" />
            </Link>

            <div className={styles.formHeader}>
              <p className={styles.formEyebrow}>Account Access</p>
              <h2 className={styles.formTitle}>Welcome back</h2>
              <p className={styles.formSubtitle}>Use your Smart Cloud credentials to continue.</p>
            </div>

            {!coreApiAvailable ? (
              <div className={`${styles.notice} ${styles.noticeWarning}`} role="status">
                <p>{CORE_API_UNAVAILABLE_MESSAGE}</p>
                <Button type="button" variant="ghostDark" size="sm" onClick={refreshAvailability} disabled={checkingAvailability}>
                  {checkingAvailability ? 'Checking Smart Cloud...' : 'Retry connection'}
                </Button>
              </div>
            ) : null}

            <form onSubmit={onSubmit} className={styles.form}>
              <label className={styles.field}>
                <span>Email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  placeholder="you@example.com"
                  className={styles.input}
                />
              </label>

              <label className={styles.field}>
                <span>Password</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className={styles.input}
                />
              </label>

              <Button type="submit" size="md" fullWidth disabled={loading || !coreApiAvailable}>
                {loading ? 'Signing in...' : 'Sign In'}
              </Button>

              {error ? (
                <p role="alert" className={styles.errorMessage}>
                  {error.message}
                              {tokenExpired ? (
                                <p role="alert" className={styles.noticeWarning}>
                                  Your session has expired. Please sign in again.
                                </p>
                              ) : null}
                </p>
              ) : null}
            </form>

            <div className={styles.formFooter}>
              <p className={styles.formFooterText}>Need an account?</p>
              <Button href="/register" variant="neutral" size="md" fullWidth>
                Sign Up (Register)
              </Button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
