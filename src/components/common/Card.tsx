import type { ReactNode } from 'react';

import styles from './Card.module.css';

interface CardProps {
  children: ReactNode;
  className?: string;
  /** Slight surface lift on hover (used for market cards only). */
  hoverable?: boolean;
  /** Remove default padding when the card hosts a table. */
  flush?: boolean;
}

export function Card({ children, className, hoverable = false, flush = false }: CardProps) {
  const classes = [styles.card, hoverable ? styles.hoverable : '', flush ? styles.flush : '', className]
    .filter(Boolean)
    .join(' ');
  return <div className={classes}>{children}</div>;
}
