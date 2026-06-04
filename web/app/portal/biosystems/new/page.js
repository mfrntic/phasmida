'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FiArrowLeft } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import Spinner from '../../components/Spinner';
import styles from '../../portal.module.css';
import BiosystemDetailsForm from '../[id]/BiosystemDetailsForm';

export default function NewBiosystemPage() {
  const auth = useAuth();
  const router = useRouter();

  if (auth.isLoading) {
    return <Spinner />;
  }

  return (
    <div className={styles.dashboard}>
      <Link href="/portal/biosystems" className={`${styles.linkChip} ${styles.backLink}`}>
        <FiArrowLeft aria-hidden="true" /> Back to biosystems
      </Link>

      <section className={`${styles.activeHeader} ${styles.biosystemHeader}`}>
        <div>
          <h3 className={styles.activeTitle}>New Biosystem</h3>
          <p className={styles.activeSub}>
            Create the biosystem shell now. Sensors and devices can be attached later from the detail page.
          </p>
        </div>
        <div className={styles.activeChips}>
          <span className={styles.activeSpeciesBadge}>
            <span className={styles.speciesLatin}>Draft</span>
          </span>
        </div>
      </section>

      <BiosystemDetailsForm
        biosystem={null}
        mode="create"
        onSaved={(created) => {
          if (created?.id) {
            router.replace(`/portal/biosystems/${created.id}`);
          }
        }}
        onCancel={() => router.push('/portal/biosystems')}
      />
    </div>
  );
}