'use client';

import { useState } from 'react';
import Button from '@/app/components/Button';
import styles from '@/app/page.module.css';

/**
 * Self-contained button + modal for prototype boundaries.
 * Accepts only serializable props so it can be used from Server Components.
 */
export default function ProtoModal({ label, target, variant = 'ghostLight', size = 'lg' }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant={variant} size={size} onClick={() => setOpen(true)}>{label}</Button>
      <div
        className={`${styles.overlay} ${open ? styles.overlayOpen : ''}`}
        onClick={() => setOpen(false)}
      >
        <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
          <h3 className={styles.modalTitle}>Prototype Boundary</h3>
          <p>{target || 'This feature is not yet available in this prototype.'}</p>
          <div className={styles.modalActions}>
            <Button variant="ghostDark" size="sm" onClick={() => setOpen(false)}>Close</Button>
            <Button variant="primary" size="sm" onClick={() => setOpen(false)}>Understood</Button>
          </div>
        </div>
      </div>
    </>
  );
}
