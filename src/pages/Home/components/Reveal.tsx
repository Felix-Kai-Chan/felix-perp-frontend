import { useEffect, useRef, useState, type ReactNode } from 'react';

import styles from '../home.module.css';

interface RevealProps {
  children: ReactNode;
  className?: string;
}

/** Safety net: content must never stay invisible if the observer never fires. */
const FALLBACK_DELAY_MS = 1200;

/**
 * Fades a section in when it enters the viewport.
 * Respects `prefers-reduced-motion` and always falls back to visible.
 */
export function Reveal({ children, className }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const fallback = window.setTimeout(() => setVisible(true), FALLBACK_DELAY_MS);

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            window.clearTimeout(fallback);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.05 },
    );
    observer.observe(element);

    return () => {
      observer.disconnect();
      window.clearTimeout(fallback);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={[styles.reveal, visible ? styles.revealIn : '', className].filter(Boolean).join(' ')}
    >
      {children}
    </div>
  );
}
