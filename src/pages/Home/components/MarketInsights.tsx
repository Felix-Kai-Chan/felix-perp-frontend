import { Link } from 'react-router-dom';

import { useI18n } from '../../../i18n';
import styles from '../home.module.css';
import { SectionHead } from './SectionHead';

const EDU_ITEMS = [
  { title: 'home.edu1Title', desc: 'home.edu1Desc' },
  { title: 'home.edu2Title', desc: 'home.edu2Desc' },
  { title: 'home.edu3Title', desc: 'home.edu3Desc' },
  { title: 'home.edu4Title', desc: 'home.edu4Desc' },
];

const PLANNED_ITEMS = [
  { title: 'insights.item1Title', desc: 'insights.item1Desc' },
  { title: 'insights.item2Title', desc: 'insights.item2Desc' },
  { title: 'insights.item3Title', desc: 'insights.item3Desc' },
];

/**
 * Region E: Market Insights.
 *
 * Education items are built into the product. The planned analysis items are
 * marked as such — no fabricated news, AI predictions or performance figures.
 */
export function MarketInsights() {
  const { t } = useI18n();

  return (
    <section className={styles.band} aria-labelledby="home-market-insights">
      <div className={styles.sectionInner}>
        <SectionHead
          id="home-market-insights"
          kicker={t('home.insightsHomeKicker')}
          title={t('home.insightsHomeTitle')}
          subtitle={t('home.insightsHomeSubtitle')}
          action={
            <Link to="/insights" className={styles.sectionAction}>
              {t('home.insightsHomeCta')}
              <span aria-hidden="true">→</span>
            </Link>
          }
        />

        <div className={styles.twoGrid}>
          <div className={styles.card}>
            <h3 className={styles.cardTitle}>{t('insights.educationLabel')}</h3>
            <p className={styles.cardCopy}>{t('insights.educationCopy')}</p>
            <ul className={styles.list}>
              {EDU_ITEMS.map((item, index) => (
                <li key={item.title} className={styles.listItem}>
                  <span className={styles.listNum}>{index + 1}</span>
                  <div>
                    <strong className={styles.listTitle}>{t(item.title)}</strong>
                    <span className={styles.listDesc}>{t(item.desc)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className={styles.card}>
            <h3 className={styles.cardTitle}>{t('home.aiKicker')}</h3>
            <p className={styles.cardCopy}>{t('home.insightsHomePlanned')}</p>
            <ul className={styles.list}>
              {PLANNED_ITEMS.map((item, index) => (
                <li key={item.title} className={styles.listItem}>
                  <span className={styles.listNum}>{index + 1}</span>
                  <div>
                    <strong className={styles.listTitle}>{t(item.title)}</strong>
                    <span className={styles.listDesc}>{t(item.desc)}</span>
                  </div>
                </li>
              ))}
            </ul>
            <p className={styles.note}>{t('home.insightsHomeNote')}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
