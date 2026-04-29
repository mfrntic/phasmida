import Link from 'next/link';
import styles from './admin.module.css';

const adminLinks = [
  { href: '/admin', label: 'Home' },
  { href: '/admin/users', label: 'Users' },
  { href: '/admin/devices', label: 'Devices' },
];

export const metadata = {
  title: 'Smart Cloud Admin | Phasmida',
  description: 'Administrative area for Smart Cloud operations.',
};

export default function AdminLayout({ children }) {
  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <aside className={styles.sidebar}>
          <p className={styles.kicker}>Smart Cloud Admin</p>
          <h1 className={styles.title}>Control Panel</h1>
          <nav className={styles.nav} aria-label="Admin navigation">
            {adminLinks.map((item) => (
              <Link key={item.href} href={item.href} className={styles.navItem}>
                {item.label}
              </Link>
            ))}
          </nav>
        </aside>
        <section className={styles.content}>{children}</section>
      </div>
    </main>
  );
}
