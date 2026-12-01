import { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';

import { useI18n } from '../../i18n';
import { useSharedWallet } from '../../hooks/walletContext';
import { Button } from '../common/Button';
import { Logo } from '../common/Logo';
import styles from './TopNav.module.css';

const NAV_ITEMS = [
  { to: '/', labelKey: 'nav.home', end: true },
  { to: '/markets', labelKey: 'nav.markets', end: false },
  { to: '/stocks', labelKey: 'nav.stocks', end: false },
  { to: '/trade', labelKey: 'nav.trade', end: false },
  { to: '/bots', labelKey: 'nav.bots', end: false },
  { to: '/relayer', labelKey: 'nav.relayer', end: false },
  { to: '/bots/account', labelKey: 'nav.botsAccount', end: false },
  { to: '/insights', labelKey: 'nav.insights', end: false },
  { to: '/portfolio', labelKey: 'nav.portfolio', end: false },
  { to: '/download', labelKey: 'nav.download', end: false },
];

const shortAddr = (addr: string) => `${addr.slice(0, 6)}…${addr.slice(-4)}`;

export function TopNav() {
  const { t, lang, toggleLang } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const wallet = useSharedWallet();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const languageLabel = lang === 'zh' ? 'EN' : '中文';

  // 已连接 → 跳到账户资产；未连接 → 触发真实钱包连接。
  const onWalletClick = () => {
    if (wallet.address) {
      navigate('/portfolio');
      return;
    }
    void wallet.connect();
  };

  const onLogout = () => {
    void wallet.disconnect();
  };

  const walletLabel = wallet.address
    ? shortAddr(wallet.address)
    : wallet.status === 'connecting'
      ? t('nav.connectWallet')
      : t('nav.connectWallet');

  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        <Logo />

        <nav className={styles.nav} aria-label="Primary">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => (isActive ? `${styles.link} ${styles.active}` : styles.link)}
            >
              {t(item.labelKey)}
            </NavLink>
          ))}
        </nav>

        <div className={styles.right}>
          <button
            type="button"
            className={styles.langButton}
            onClick={toggleLang}
            aria-label={t('nav.language')}
          >
            {languageLabel}
          </button>
          <Button
            size="sm"
            className={styles.walletButton}
            onClick={onWalletClick}
            disabled={wallet.status === 'unavailable' || wallet.status === 'connecting'}
            title={wallet.status === 'unavailable' ? t('portfolio.noWallet') : undefined}
          >
            {wallet.status === 'unavailable' ? t('portfolio.noWallet') : walletLabel}
          </Button>
          {wallet.address && (
            <>
              <Button size="sm" variant="ghost" onClick={() => void wallet.switchAccount()} title="切换账户">
                切换账户
              </Button>
              <Button size="sm" variant="ghost" className={styles.logoutButton} onClick={onLogout} title={t('nav.logout')}>
                {t('nav.logout')}
              </Button>
            </>
          )}
          <button
            type="button"
            className={styles.menuButton}
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
          >
            <span className={menuOpen ? `${styles.menuIcon} ${styles.menuIconOpen}` : styles.menuIcon} aria-hidden="true" />
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className={styles.mobilePanel}>
          <nav className={styles.mobileNav} aria-label="Mobile">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  isActive ? `${styles.mobileLink} ${styles.mobileLinkActive}` : styles.mobileLink
                }
              >
                {t(item.labelKey)}
              </NavLink>
            ))}
          </nav>
          <div className={styles.mobileActions}>
            <button type="button" className={styles.langButton} onClick={toggleLang}>
              {languageLabel}
            </button>
            <Button
              size="sm"
              onClick={onWalletClick}
              disabled={wallet.status === 'unavailable' || wallet.status === 'connecting'}
            >
              {wallet.status === 'unavailable' ? t('portfolio.noWallet') : walletLabel}
            </Button>
            {wallet.address && (
              <>
                <Button size="sm" variant="ghost" onClick={() => void wallet.switchAccount()} title="切换账户">
                  切换账户
                </Button>
                <Button size="sm" variant="ghost" onClick={onLogout} title={t('nav.logout')}>
                  {t('nav.logout')}
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}