import { Button } from '../../../components/common/Button';
import { useI18n } from '../../../i18n';
import styles from '../hero.module.css';
import { BrandVisual } from './BrandVisual';

const CAPABILITIES = [
  { key: 'home.visualPerpetual' },
  { key: 'home.visualSettlement' },
  { key: 'home.visualMarketData' },
  { key: 'home.capExecution' },
];

export function Hero() {
  const { t } = useI18n();

  return (
    <section className={styles.hero} aria-labelledby="felix-hero-title">
      <div className={styles.heroInner}>
        <div className={styles.copy}>
          <p className={styles.kicker}>
            <span className={styles.kickerDot} aria-hidden="true" />
            {t('home.heroKicker')}
          </p>

          <p className={styles.brand}>{t('home.heroTitleBrand')}</p>

          <h1 id="felix-hero-title" className={styles.headline}>
            {t('home.heroTitleLine')}
          </h1>

          <p className={styles.intro}>{t('home.heroSubtitle')}</p>

          <div className={styles.actions}>
            <Button to="/markets">{t('home.heroPrimary')}</Button>
            <Button to="/trade" variant="secondary">
              {t('home.heroTradeBtc')}
            </Button>
          </div>

          <p className={styles.note}>{t('home.heroNote')}</p>

          <ul className={styles.capabilities} aria-label={t('home.capabilitiesAlt')}>
            {CAPABILITIES.map((item) => (
              <li key={item.key} className={styles.capability}>
                <span className={styles.capabilityDot} aria-hidden="true" />
                {t(item.key)}
              </li>
            ))}
          </ul>
        </div>

        <BrandVisual />
      </div>
    </section>
  );
}
