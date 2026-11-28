import type { ReactNode } from 'react';

import styles from './PageHeader.module.css';

interface PageHeaderProps {
  kicker?: string;
  title: string;
  description?: string;
  badges?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ kicker, title, description, badges, actions }: PageHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.primary}>
        {kicker && <p className={styles.kicker}>{kicker}</p>}
        <div className={styles.titleRow}>
          <h1 className={styles.title}>{title}</h1>
          {badges && <div className={styles.badges}>{badges}</div>}
        </div>
        {description && <p className={styles.description}>{description}</p>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
  );
}
