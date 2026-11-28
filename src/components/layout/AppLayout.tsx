import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';

import { Footer } from './Footer';
import { TopNav } from './TopNav';
import styles from './AppLayout.module.css';

export function AppLayout() {
  const { pathname } = useLocation();
  /**
   * The official site is light; the trading terminal keeps the dark system.
   * The scope is applied to <body> so overscroll and the sticky header follow
   * the same theme without every page re-declaring tokens.
   */
  const isTerminal = pathname === '/trade' || pathname.startsWith('/trade/');

  useEffect(() => {
    document.body.classList.toggle('theme-dark', isTerminal);
    return () => document.body.classList.remove('theme-dark');
  }, [isTerminal]);

  return (
    <div className={styles.shell}>
      <TopNav />
      <main className={styles.main}>
        <div className={styles.container}>
          <Outlet />
        </div>
      </main>
      <Footer />
    </div>
  );
}
