import { useI18n } from '../../../i18n';
import styles from '../home.module.css';
import { Carousel } from './Carousel';
import { Reveal } from './Reveal';
import { SectionHead } from './SectionHead';

const ITEMS = [
  { title: 'home.edu1Title', desc: 'home.edu1Desc' },
  { title: 'home.edu2Title', desc: 'home.edu2Desc' },
  { title: 'home.edu3Title', desc: 'home.edu3Desc' },
  { title: 'home.edu4Title', desc: 'home.edu4Desc' },
];

export function EducationSection() {
  const { t } = useI18n();

  return (
    <Reveal>
      <section className={styles.section} aria-labelledby="home-education">
        <SectionHead
          id="home-education"
          kicker={t('home.eduKicker')}
          title={t('home.eduTitle')}
          subtitle={t('home.eduSubtitle')}
        />

        <Carousel ariaLabel={t('home.eduTitle')}>
          {ITEMS.map((item) => (
            <article key={item.title} className={styles.eduCard}>
              <h3 className={styles.eduTitle}>{t(item.title)}</h3>
              <p className={styles.eduDesc}>{t(item.desc)}</p>
            </article>
          ))}
        </Carousel>
      </section>
    </Reveal>
  );
}
