'use client';

import { Suspense } from 'react';
import Spinner from '../../components/Spinner';
import RulesEditor from './_components/RulesEditor';

// The editor reads ?type= (deep link from the inbox), so it renders inside Suspense.
export default function AlertRulesPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <RulesEditor />
    </Suspense>
  );
}
