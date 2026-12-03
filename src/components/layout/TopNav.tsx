import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';

import { useI18n } from '../../i18n';
import { useSharedWallet } from '../../hooks/walletContext';
import { EXPLORER_BASE } from '../../config/trade';
import { Button } from '../common/Button';
import { Logo } from '../common/Logo';
import styles from './TopNav.module.css';

const NAV_ITEMS = [
  { to: '/', labelKey: 'nav.home', end: true },
  { to: '/markets', labelKey: 'nav.markets', end: false },
  { to: '/stocks', labelKey: 'nav.stocks', end: false },
  { to: '/trade', labelKey: 'nav.trade', end: false },
  { to: '/bots', labelKey: 'nav.bots', end: false },
  { to: '/keepers', labelKey: 'nav.keepers', end: false },
  { to: '/relayer', labelKey: 'nav.relayer', end: false },
  { to: '/orders', labelKey: 'nav.orders', end: false },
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
  const [accountOpen, setAccountOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!accountOpen) return;
    const onDown = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setAccountOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [accountOpen]);

  const copyAddress = async () => {
    if (!wallet.address) return;
    try {
      await navigator.clipboard.writeText(wallet.address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      /* ignore */
    }
  };

  const onSwitchAccount = () => {
    setAccountOpen(false);
    void wallet.switchAccount();
  };

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const languageLabel = lang === 'zh' ? 'EN' : '中文';

  // 未连接时触发真实钱包连接；已连接账户操作改由下拉菜单承载。
  const onWalletClick = () => {
    void wallet.connect();
  };

  const onLogout = () => {
    setAccountOpen(false);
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
          {wallet.address ? (
            <div className={styles.accountMenu} ref={accountRef}>
              <Button
                size="sm"
                className={styles.walletButton}
                onClick={() => setAccountOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                title={wallet.address}
              >
                {shortAddr(wallet.address)}
              </Button>
              {accountOpen && (
                <div className={styles.dropdown} role="menu">
                  <button type="button" className={styles.dropdownAddr} onClick={copyAddress} title={wallet.address}>
                    <span className={styles.dropdownAddrText}>{wallet.address}</span>
                    <span className={styles.dropdownHint}>{copied ? t('nav.copied') : t('nav.copyAddress')}</span>
                  </button>
                  <button
                    type="button"
                    className={styles.dropdownItem}
                    role="menuitem"
                    onClick={() => { setAccountOpen(false); navigate('/portfolio'); }}
                  >
                    {t('nav.viewAssets')}
                  </button>
                  <a
                    className={styles.dropdownItem}
                    role="menuitem"
                    href={`${EXPLORER_BASE}/address/${wallet.address}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setAccountOpen(false)}
                  >
                    {t('nav.viewOnExplorer')}
                  </a>
                  <button type="button" className={styles.dropdownItem} role="menuitem" onClick={onSwitchAccount}>
                    {t('nav.switchAccount')}
                  </button>
                  <button
                    type="button"
                    className={`${styles.dropdownItem} ${styles.dropdownDanger}`}
                    role="menuitem"
                    onClick={onLogout}
                  >
                    {t('nav.logout')}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Button
              size="sm"
              className={styles.walletButton}
              onClick={onWalletClick}
              disabled={wallet.status === 'unavailable' || wallet.status === 'connecting'}
              title={wallet.status === 'unavailable' ? t('portfolio.noWallet') : undefined}
            >
              {wallet.status === 'unavailable' ? t('portfolio.noWallet') : walletLabel}
            </Button>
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
            {wallet.address ? (
              <>
                <button type="button" className={styles.mobileAddr} onClick={copyAddress} title={wallet.address}>
                  {copied ? t('nav.copied') : shortAddr(wallet.address)}
                </button>
                <Button size="sm" variant="ghost" onClick={onSwitchAccount}>{t('nav.switchAccount')}</Button>
                <Button size="sm" variant="ghost" onClick={onLogout}>{t('nav.logout')}</Button>
              </>
            ) : (
              <Button
                size="sm"
                onClick={onWalletClick}
                disabled={wallet.status === 'unavailable' || wallet.status === 'connecting'}
              >
                {wallet.status === 'unavailable' ? t('portfolio.noWallet') : walletLabel}
              </Button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}