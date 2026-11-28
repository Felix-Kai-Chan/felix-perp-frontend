import { useI18n } from '../../../i18n';
import styles from '../home.module.css';
import { SectionHead } from './SectionHead';

const ITEMS = [
  { index: '01', title: 'home.why1Title', desc: 'home.why1Desc' },
  { index: '02', title: 'home.why2Title', desc: 'home.why2Desc' },
  { index: '03', title: 'home.why3Title', desc: 'home.why3Desc' },
  { index: '04', title: 'home.why4Title', desc: 'home.why4Desc' },
];

/**
 * Region C: Why FELIX.
 *
 * Only capabilities that actually exist today (or are explicit product
 * commitments) are described — no invented latency, volume, TVL or audit
 * claims.
 */
export function WhyFelix() {
  const { t } = useI18n();

  return (
    <section className={styles.band} aria-labelledby="home-why-felix">
      <div className={styles.sectionInner}>
        <SectionHead
          id="home-why-felix"
          kicker={t('home.whyKicker')}
          title={t('home.whyTitle')}
          subtitle={t('home.whySubtitle')}
        />

        <div className={styles.whyGrid}>
          {ITEMS.map((item) => (
            <article key={item.index} className={styles.whyItem}>
              <span className={`num ${styles.whyIndex}`}>{item.index}</span>
              <h3 className={styles.whyTitle}>{t(item.title)}</h3>
              <p className={styles.whyDesc}>{t(item.desc)}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
