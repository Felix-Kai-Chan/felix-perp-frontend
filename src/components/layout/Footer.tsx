import { Link } from 'react-router-dom';

import { useI18n } from '../../i18n';
import styles from './Footer.module.css';

export function Footer() {
  const { t } = useI18n();
  const year = new Date().getFullYear();

  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.brand}>
          <div className={styles.brandRow}>
            <span className={styles.brandName}>{t('brand.name')}</span>
            <span className={styles.brandTag}>{t('brand.tagline')}</span>
          </div>
          <p className={styles.note}>{t('footer.note')}</p>
          <p className={styles.disclaimer}>{t('footer.disclaimer')}</p>
        </div>

        <div className={styles.columns}>
          <div className={styles.column}>
            <p className={styles.heading}>{t('footer.markets')}</p>
            <Link to="/markets" className={styles.link}>
              {t('nav.markets')}
            </Link>
            <Link to="/stocks" className={styles.link}>
              {t('nav.stocks')}
            </Link>
            <Link to="/trade" className={styles.link}>
              {t('nav.trade')}
            </Link>
          </div>
          <div className={styles.column}>
            <p className={styles.heading}>{t('footer.product')}</p>
            <Link to="/" className={styles.link}>
              {t('nav.home')}
            </Link>
            <Link to="/insights" className={styles.link}>
              {t('nav.insights')}
            </Link>
            <Link to="/portfolio" className={styles.link}>
              {t('nav.portfolio')}
            </Link>
          </div>
          <div className={styles.column}>
            <p className={styles.heading}>{t('footer.company')}</p>
            <Link to="/download" className={styles.link}>
              {t('nav.download')}
            </Link>
            <Link to="/register" className={styles.link}>
              {t('nav.register')}
            </Link>
          </div>
        </div>
      </div>

      <div className={styles.bottom}>
        <span>
          © {year} {t('footer.rights')}
        </span>
        <span className={styles.stage}>{t('footer.stage')}</span>
      </div>
    </footer>
  );
}
