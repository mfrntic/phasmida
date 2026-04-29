'use client';

import { FiMoon, FiSun } from 'react-icons/fi';
import { useTheme } from '@/lib/use-theme';
import styles from '../portal.module.css';

export default function ThemeToggleIcon() {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      className={`${styles.button} ${styles.iconButton}`}
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
    >
      {isDark ? <FiSun aria-hidden="true" /> : <FiMoon aria-hidden="true" />}
    </button>
  );
}
