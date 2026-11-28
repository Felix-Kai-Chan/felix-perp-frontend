import { useI18n } from '../../../i18n';
import styles from '../hero.module.css';

const TAGS = [
  { value: 'BTC-PERP', label: 'home.visualBtc', className: styles.tagA },
  { value: '10×', label: 'home.heroStatLeverageLabel', className: styles.tagB },
  { value: 'ON-CHAIN', label: 'home.visualSettlement', className: styles.tagC },
];

/**
 * Hero brand visual — pearl white orbit installation.
 *
 * Built entirely from CSS shapes: a wide ceramic ellipse with visible thickness,
 * a soft inner core, and two pearl spheres whose z-order against the near arc
 * creates real front/back depth. Static by default; the only motion is a very
 * slow pearl float that stops under `prefers-reduced-motion`.
 */
export function BrandVisual() {
  const { t } = useI18n();

  return (
    <div className={styles.visual}>
      <div className={styles.stage} role="img" aria-label={t('home.visualAlt')}>
        <div className={styles.artwork} aria-hidden="true">
          <div className={styles.groundShadow} />
          <div className={styles.core} />
          <div className={styles.orbitBack} />
          <div className={styles.orbitThickness} />
          <div className={`${styles.pearl} ${styles.pearlLeft}`}>
            <span className={styles.pearlHighlight} />
          </div>
          <div className={`${styles.pearl} ${styles.pearlRight}`}>
            <span className={styles.pearlHighlight} />
          </div>
          <div className={styles.orbitFront} />
        </div>

        <div className={styles.tags} aria-hidden="true">
          {TAGS.map((tag) => (
            <div key={tag.value} className={`${styles.tag} ${tag.className}`}>
              <span className={`${styles.tagValue} num`}>{tag.value}</span>
              <span className={styles.tagLabel}>{t(tag.label)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
