import type { ReactNode } from 'react';

import { useI18n } from '../../i18n';
import styles from './StateViews.module.css';

export function LoadingState({ label }: { label?: string }) {
  return (
    <div className={styles.state} role="status" aria-live="polite">
      <span className={styles.spinner} aria-hidden="true" />
      {label && <p className={styles.label}>{label}</p>}
    </div>
  );
}

interface StateProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: StateProps) {
  return (
    <div className={styles.state}>
      <span className={styles.icon} aria-hidden="true" />
      <p className={styles.title}>{title}</p>
      {description && <p className={styles.label}>{description}</p>}
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}

export function ErrorState({
  title,
  description,
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className={styles.state} role="alert">
      <span className={[styles.icon, styles.iconError].join(' ')} aria-hidden="true" />
      <p className={styles.title}>{title ?? t('notFound.title')}</p>
      {description && <p className={styles.label}>{description}</p>}
      {onRetry && (
        <div className={styles.action}>
          <button type="button" className={styles.retry} onClick={onRetry}>
            {t('common.view')}
          </button>
        </div>
      )}
    </div>
  );
}
