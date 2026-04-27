'use client';

import Link from 'next/link';
import styles from './Button.module.css';

function cx(...classes) {
  return classes.filter(Boolean).join(' ');
}

export default function Button({
  href,
  type = 'button',
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  icon: Icon,
  iconPosition = 'left',
  className,
  children,
  ...props
}) {
  const classNames = cx(
    styles.base,
    styles[variant],
    styles[size],
    fullWidth ? styles.fullWidth : null,
    className
  );

  const content = (
    <>
      {Icon && iconPosition === 'left' ? <Icon aria-hidden="true" className={styles.icon} /> : null}
      <span>{children}</span>
      {Icon && iconPosition === 'right' ? <Icon aria-hidden="true" className={styles.icon} /> : null}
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
