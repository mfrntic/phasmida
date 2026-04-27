'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { FiArrowLeft } from 'react-icons/fi';
import { CORE_API_UNAVAILABLE_MESSAGE, verifyEmailWithCoreApi } from '@/lib/core-auth-api';
import { useCoreApiAvailability } from '@/lib/use-core-api-availability';
import Button from '@/app/components/Button';
import styles from './page.module.css';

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

      setSuccessMessage('Email verified. You can now sign in to Smart Cloud.');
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
        <section className={styles.brandPanel} aria-label="Verify your Phasmida Smart Cloud email">
          <Link href="/" className={styles.wordmark}>
            <Image src="/phasmida_sticker_new.png" alt="Phasmida logo" width={56} height={56} className={styles.wordmarkImage} priority />
            <span>Phasmida</span>
          </Link>

          <p className={styles.eyebrow}>SMART CLOUD ACCESS</p>
          <h1 className={styles.title}>Verify your email address.</h1>
          <p className={styles.intro}>
            Confirm your account token to unlock Smart Cloud access and continue to the terrarium workspace.
          </p>

          <div className={styles.featureList}>
            <div className={styles.featureItem}>
              <strong>Secure activation</strong>
              <span>Email verification confirms account ownership before your first sign in.</span>
            </div>
            <div className={styles.featureItem}>
              <strong>One-step confirmation</strong>
              <span>Paste or open your verification token and finalize account setup in seconds.</span>
            </div>
            <div className={styles.featureItem}>
              <strong>Ready for operations</strong>
              <span>Once verified, you can monitor telemetry and enclosure status in real time.</span>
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
              <h2 className={styles.formTitle}>Verify account</h2>
              <p className={styles.formSubtitle}>Review the token and confirm your Smart Cloud email.</p>
            </div>

            {!coreApiAvailable ? (
              <div className={`${styles.notice} ${styles.noticeWarning}`} role="status">
                <p>{CORE_API_UNAVAILABLE_MESSAGE}</p>
                <Button type="button" variant="ghostDark" size="sm" onClick={refreshAvailability} disabled={checkingAvailability}>
                  {checkingAvailability ? 'Checking Smart Cloud...' : 'Retry connection'}
                </Button>
              </div>
            ) : null}

            <div className={styles.form}>
              <label className={styles.field}>
                <span>Verification token</span>
                <input
                  type="text"
                  value={token}
                  readOnly
                  placeholder="Token is missing from URL"
                  className={`${styles.input} ${styles.readonlyInput}`}
                />
              </label>

              <Button type="button" size="md" fullWidth onClick={onVerify} disabled={loading || !token || !coreApiAvailable}>
                {loading ? 'Verifying...' : 'Verify email'}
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
            </div>

            <div className={styles.formFooter}>
              <p className={styles.formFooterText}>Already verified?</p>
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

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <main className={styles.page}>
          <div className={styles.loadingShell}>
            <p>Loading verification details...</p>
          </div>
        </main>
      }
    >
      <VerifyEmailPageContent />
    </Suspense>
  );
}
