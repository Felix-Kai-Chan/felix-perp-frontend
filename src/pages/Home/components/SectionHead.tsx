import type { ReactNode } from 'react';

import styles from '../home.module.css';

interface SectionHeadProps {
  id: string;
  kicker: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}

export function SectionHead({ id, kicker, title, subtitle, action }: SectionHeadProps) {
  return (
    <div className={styles.sectionHead}>
      <div className={styles.sectionHeading}>
        <p className={styles.sectionKicker}>{kicker}</p>
        <h2 id={id} className={styles.sectionTitle}>
          {title}
        </h2>
        {subtitle && <p className={styles.sectionSubtitle}>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
