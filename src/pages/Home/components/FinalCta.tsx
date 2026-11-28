import { Button } from '../../../components/common/Button';
import { useI18n } from '../../../i18n';
import styles from '../home.module.css';

export function FinalCta() {
  const { t } = useI18n();

  return (
    <section className={styles.finalCta} aria-labelledby="home-final-cta">
      <h2 id="home-final-cta" className={styles.finalCtaTitle}>
        {t('home.ctaTitle')}
      </h2>
      <p className={styles.finalCtaSubtitle}>{t('home.ctaSubtitle')}</p>
      <div className={styles.finalCtaActions}>
        <Button to="/trade">{t('home.ctaButton')}</Button>
      </div>
      <p className={styles.finalCtaNote}>{t('home.ctaNote')}</p>
    </section>
  );
}
