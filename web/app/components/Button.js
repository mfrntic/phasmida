'use client';

import Link from 'next/link';
import styles from './Button.module.css';

function cx(...classes) {
  return classes.filter(Boolean).join(' ');
}

const VARIANT_CLASS_NAMES = {
  primary: styles.primary,
  ghostDark: styles.ghostDark,
  ghostLight: styles.ghostLight,
  neutral: styles.neutral,
  success: styles.success,
  danger: styles.danger,
};

/**
 * Available button variants:
 * primary, ghostDark, ghostLight, neutral, success, danger.
 */
export default function Button({
  href,
  type = 'button',
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  icon: Icon,
  iconPosition = 'left',
  iconClassName,
  className,
  children,
  ...props
}) {
  const classNames = cx(
    styles.base,
    VARIANT_CLASS_NAMES[variant] || styles.primary,
    styles[size],
    fullWidth ? styles.fullWidth : null,
    className
  );

  const content = (
    <>
      {Icon && iconPosition === 'left' ? <Icon aria-hidden="true" className={cx(styles.icon, iconClassName)} /> : null}
      <span>{children}</span>
      {Icon && iconPosition === 'right' ? <Icon aria-hidden="true" className={cx(styles.icon, iconClassName)} /> : null}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={classNames} {...props}>
        {content}
      </Link>
    );
  }

  return (
    <button type={type} className={classNames} {...props}>
      {content}
    </button>
  );
}
