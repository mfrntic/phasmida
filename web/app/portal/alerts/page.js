'use client';

import { Suspense } from 'react';
import Spinner from '../components/Spinner';
import AlertsInbox from './_components/AlertsInbox';

// The inbox reads its filters from the URL (useSearchParams), so it renders
// inside a Suspense boundary.
export default function AlertsPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <AlertsInbox />
    </Suspense>
  );
}
