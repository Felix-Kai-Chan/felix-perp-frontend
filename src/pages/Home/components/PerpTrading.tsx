import { Badge } from '../../../components/common/Badge';
import { Button } from '../../../components/common/Button';
import { useI18n } from '../../../i18n';
import styles from '../home.module.css';
import { Reveal } from './Reveal';
import { SectionHead } from './SectionHead';
import { TerminalPreview } from './TerminalPreview';

const ITEMS = [
  { title: 'home.perp1Title', desc: 'home.perp1Desc' },
  { title: 'home.perp2Title', desc: 'home.perp2Desc' },
  { title: 'home.perp3Title', desc: 'home.perp3Desc' },
  { title: 'home.perp4Title', desc: 'home.perp4Desc' },
  { title: 'home.perp5Title', desc: 'home.perp5Desc' },
  { title: 'home.perp6Title', desc: 'home.perp6Desc' },
];

export function PerpTrading() {
  const { t } = useI18n();

  return (
    <Reveal>
      <section className={styles.section} aria-labelledby="home-perp">
        <SectionHead
          id="home-perp"
          kicker={t('home.perpKicker')}
          title={t('home.perpTitle')}
          subtitle={t('home.perpSubtitle')}
          action={<Badge tone="live">{t('home.featuredLive')}</Badge>}
        />

        <div className={styles.perpLayout}>
          <div>
            <div className={styles.perpList}>
              {ITEMS.map((item) => (
                <article key={item.title} className={styles.perpItem}>
                  <h3 className={styles.perpItemTitle}>{t(item.title)}</h3>
                  <p className={styles.perpItemDesc}>{t(item.desc)}</p>
                </article>
              ))}
            </div>

            <div className={styles.perpActions}>
              <Button to="/trade">{t('home.perpCta')}</Button>
            </div>
          </div>

          <div>
            <p className={styles.previewPaneLabel}>{t('home.perpPreviewLabel')}</p>
            <TerminalPreview />
          </div>
        </div>
      </section>
    </Reveal>
  );
}
