import { Link } from 'react-router-dom';

import { LOGO_IMAGE_SRC } from '../../assets/brand/brand.config';
import { useI18n } from '../../i18n';
import styles from './Logo.module.css';

interface LogoProps {
  /** Kept for API compatibility with compact placements (e.g. Register page). */
  compact?: boolean;
}

/**
 * Navigation logo.
 *
 * Renders the supplied complete lockup (black fox outline + FELIX wordmark) as a
 * single asset — never split into mark-only or wordmark-only variants, and never
 * wrapped in its own white card. The intrinsic aspect ratio is preserved.
 */
export function Logo({ compact = false }: LogoProps) {
  const { t } = useI18n();
  return (
    <Link to="/" className={styles.logo} aria-label={t('nav.brandAria')}>
      <img
        className={compact ? `${styles.image} ${styles.imageCompact}` : styles.image}
        src={LOGO_IMAGE_SRC}
        alt={`${t('brand.name')} ${t('brand.tagline')}`}
      />
    </Link>
  );
}
