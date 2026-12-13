import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';

import { Footer } from './Footer';
import { TopNav } from './TopNav';
import { AiAssistant } from './AiAssistant';
import styles from './AppLayout.module.css';

export function AppLayout() {
  const { pathname } = useLocation();
  /**
   * 交易终端 /trade 走更深的 terminal 深色；其余所有公开页面
   *（Home / Markets / Stocks / Bots / Portfolio / Insights / Download /
   * Register / NotFound）全部统一为协调的深蓝系（navy），各板块配色搭配一致。
   * 作用域挂在 <body> 上，超长滚动、粘性表头与概要卡片共享同一套深色 tokens。
   */
  const isTerminal = pathname === '/trade' || pathname.startsWith('/trade/');
  const isNavy = !isTerminal;

  useEffect(() => {
    document.body.classList.toggle('theme-dark', isTerminal);
    document.body.classList.toggle('theme-navy', isNavy && !isTerminal);
    return () => {
      document.body.classList.remove('theme-dark');
      document.body.classList.remove('theme-navy');
    };
  }, [isTerminal, isNavy]);

  return (
    <div className={styles.shell}>
      <TopNav />
      <main className={styles.main}>
        <div className={styles.container}>
          <Outlet />
        </div>
      </main>
      <Footer />
      <AiAssistant />
    </div>
  );
}
