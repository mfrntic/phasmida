'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { FiArrowLeft } from 'react-icons/fi';
import { CORE_API_UNAVAILABLE_MESSAGE, registerWithCoreApi } from '@/lib/core-auth-api';
import { useCoreApiAvailability } from '@/lib/use-core-api-availability';
import Button from '@/app/components/Button';
import styles from './page.module.css';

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

      setSuccessMessage('Account created. Check your email for the verification link.');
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
        <section className={styles.brandPanel} aria-label="Create your Phasmida Smart Cloud account">
          <Link href="/" className={styles.wordmark}>
            <Image src="/phasmida_sticker_new.png" alt="Phasmida logo" width={56} height={56} className={styles.wordmarkImage} priority />
            <span>Phasmida</span>
          </Link>

          <p className={styles.eyebrow}>SMART CLOUD ACCESS</p>
          <h1 className={styles.title}>Sign up for your terrarium workspace.</h1>
          <p className={styles.intro}>
            Create your account to start monitoring telemetry, enclosure health, and operational events in one place.
          </p>

          <div className={styles.featureList}>
            <div className={styles.featureItem}>
              <strong>Fast setup</strong>
              <span>Create credentials in under a minute and continue straight to verification.</span>
            </div>
            <div className={styles.featureItem}>
              <strong>Verified identity</strong>
              <span>Email verification keeps access tied to valid operators and protected sessions.</span>
            </div>
            <div className={styles.featureItem}>
              <strong>Ready for operations</strong>
              <span>Designed for teams who need reliable visibility into live enclosure conditions.</span>
            </div>
          </div>
        </section>

        <section className={styles.formPanel}>
          <div className={styles.formCard}>
            <Link href="/" className={styles.backLink} aria-label="Back to home" title="Back to home">
              <FiArrowLeft aria-hidden="true" />
            </Link>

            <div className={styles.formHeader}>
              <p className={styles.formEyebrow}>Account Setup</p>
              <h2 className={styles.formTitle}>Create your account</h2>
              <p className={styles.formSubtitle}>Use your email and a secure password to continue.</p>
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
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  className={styles.input}
                />
              </label>

              <Button type="submit" size="md" fullWidth disabled={loading || !coreApiAvailable}>
                {loading ? 'Creating account...' : 'Sign Up'}
              </Button>

              {error ? (
                <p role="alert" className={styles.errorMessage}>
                  {error.message}
                </p>
              ) : null}

              {successMessage ? (
                <p role="status" className={styles.successMessage}>
                  {successMessage}
                </p>
              ) : null}
            </form>

            <div className={styles.formFooter}>
              <p className={styles.formFooterText}>Already have an account?</p>
              <Button href="/login" variant="neutral" size="md" fullWidth>
                Sign in
              </Button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
