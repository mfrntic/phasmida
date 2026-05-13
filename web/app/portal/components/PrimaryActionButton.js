'use client';

import { FiPlus } from 'react-icons/fi';
import styles from '../portal.module.css';

export default function PrimaryActionButton({
  children,
  onClick,
  disabled = false,
  title,
  ariaDisabled,
  type = 'button',
}) {
  return (
    <button
      type={type}
      className={styles.primaryButton}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-disabled={ariaDisabled}
    >
      <FiPlus aria-hidden="true" /> {children}
    </button>
  );
}
