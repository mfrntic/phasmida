'use client';

import { useSyncExternalStore } from 'react';
import { FiArrowRight, FiLogIn } from 'react-icons/fi';
import Button from '@/app/components/Button';
import { useAuth } from '@/lib/use-auth';

const subscribe = () => () => {};

/**
 * Smart Cloud call to action that follows the visitor's sign-in state:
 * signed in → open the dashboard; signed out → create an account (and optionally sign in).
 */
export default function CloudCta({
  size = 'lg',
  className,
  primaryClassName,
  showSignIn = false,
  signInVariant = 'ghostLight',
}) {
  const auth = useAuth();
  const isHydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const signedIn = isHydrated && auth.isAuthenticated && auth.user;

  if (signedIn) {
    return (
      <Button
        variant="primary"
        size={size}
        href="/portal"
        icon={FiArrowRight}
        iconPosition="right"
        className={[className, primaryClassName].filter(Boolean).join(' ') || undefined}
      >
        Open Smart Cloud Dashboard
      </Button>
    );
  }

  return (
    <>
      <Button
        variant="primary"
        size={size}
        href="/register"
        className={[className, primaryClassName].filter(Boolean).join(' ') || undefined}
      >
        Create free account
      </Button>
      {showSignIn ? (
        <Button variant={signInVariant} size={size} href="/login" icon={FiLogIn} className={className}>
          Sign in
        </Button>
      ) : null}
    </>
  );
}
