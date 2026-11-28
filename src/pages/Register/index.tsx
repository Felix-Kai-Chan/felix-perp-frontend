import { Link } from 'react-router-dom';

import { Button } from '../../components/common/Button';
import { Logo } from '../../components/common/Logo';
import { useI18n } from '../../i18n';
import styles from '../pages.module.css';

export default function RegisterPage() {
  const { t } = useI18n();

  return (
    <div className={styles.authLayout}>
      <section className={styles.authPanel} aria-labelledby="register-title">
        <Logo compact />
        <h1 id="register-title" className={styles.authTitle}>
          {t('register.title')}
        </h1>
        <p className={styles.authSubtitle}>{t('register.subtitle')}</p>

        <form className={styles.authForm} onSubmit={(event) => event.preventDefault()}>
          <label className={styles.formLabel}>
            {t('register.emailLabel')}
            <input className={styles.formInput} type="email" placeholder={t('register.emailPlaceholder')} disabled />
          </label>
          <div className={styles.authActions}>
            <Button type="submit" disabled title={t('register.comingSoon')}>
              {t('register.submit')}
            </Button>
            <Button variant="secondary" disabled title={t('nav.connectNotice')}>
              {t('register.wallet')}
            </Button>
          </div>
        </form>

        <p className={styles.authFootnote}>
          {t('register.existingAccount')} {t('register.loginComingSoon')}{' '}
          <Link className={styles.authLink} to="/">
            {t('notFound.back')}
          </Link>
        </p>
      </section>

      <aside className={styles.authVisual} aria-label={t('home.visualAlt')}>
        <div className={styles.authVisualCore} aria-hidden="true" />
        <div className={styles.authVisualLabel}>
          <span>FELIX</span>
          <span>{t('home.visualSettlement')}</span>
        </div>
      </aside>
    </div>
  );
}
