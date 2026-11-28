import { Badge } from '../../../components/common/Badge';
import { Button } from '../../../components/common/Button';
import { useI18n } from '../../../i18n';
import styles from '../home.module.css';
import { Reveal } from './Reveal';
import { SectionHead } from './SectionHead';

const ITEMS = [
  { title: 'home.ai1Title', desc: 'home.ai1Desc' },
  { title: 'home.ai2Title', desc: 'home.ai2Desc' },
  { title: 'home.ai3Title', desc: 'home.ai3Desc' },
  { title: 'home.ai4Title', desc: 'home.ai4Desc' },
];

export function AiInsightsSection() {
  const { t } = useI18n();

  return (
    <Reveal>
      <section className={styles.section} aria-labelledby="home-ai">
        <SectionHead
          id="home-ai"
          kicker={t('home.aiKicker')}
          title={t('home.aiTitle')}
          subtitle={t('home.aiSubtitle')}
          action={<Badge tone="planned">{t('insights.planned')}</Badge>}
        />

        <div className={styles.aiGrid}>
          {ITEMS.map((item) => (
            <article key={item.title} className={styles.aiCard}>
              <h3 className={styles.aiTitle}>{t(item.title)}</h3>
              <p className={styles.aiDesc}>{t(item.desc)}</p>
            </article>
          ))}
        </div>

        <div className={styles.aiCta}>
          <Button to="/insights" variant="secondary" size="sm">
            {t('home.aiCta')}
          </Button>
        </div>
      </section>
    </Reveal>
  );
}
