import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { useI18n } from '../../../i18n';
import styles from '../home.module.css';

interface CarouselProps {
  ariaLabel: string;
  children: ReactNode;
}

/**
 * Horizontal card rail: native scroll + snap, arrow buttons, keyboard arrows and
 * mouse drag. Touch uses the platform's native momentum scrolling.
 */
export function Carousel({ ariaLabel, children }: CarouselProps) {
  const { t } = useI18n();
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; left: number } | null>(null);
  const suppressClickRef = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  const updateEdges = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    setAtStart(el.scrollLeft <= 2);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 2);
  }, []);

  useEffect(() => {
    updateEdges();
    window.addEventListener('resize', updateEdges);
    return () => window.removeEventListener('resize', updateEdges);
  }, [updateEdges]);

  const scrollByCard = (direction: 1 | -1) => {
    const el = viewportRef.current;
    if (!el) return;
    const first = el.querySelector<HTMLElement>('[data-carousel-item]');
    const step = first ? first.offsetWidth + 12 : el.clientWidth * 0.8;
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return; // let the browser handle touch scrolling
    const el = viewportRef.current;
    if (!el) return;
    dragRef.current = { x: event.clientX, left: el.scrollLeft };
    suppressClickRef.current = false;
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const el = viewportRef.current;
    const drag = dragRef.current;
    if (!el || !drag) return;
    const delta = event.clientX - drag.x;
    if (Math.abs(delta) > 6) {
      suppressClickRef.current = true;
      setDragging(true);
      el.scrollLeft = drag.left - delta;
    }
  };

  const endDrag = () => {
    dragRef.current = null;
    setDragging(false);
  };

  const onClickCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      event.preventDefault();
      event.stopPropagation();
      suppressClickRef.current = false;
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      scrollByCard(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      scrollByCard(-1);
    }
  };

  return (
    <div className={styles.carousel}>
      <div
        ref={viewportRef}
        className={[styles.carouselViewport, dragging ? styles.carouselDragging : '']
          .filter(Boolean)
          .join(' ')}
        role="group"
        aria-roledescription="carousel"
        aria-label={ariaLabel}
        tabIndex={0}
        onScroll={updateEdges}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onClickCapture={onClickCapture}
      >
        {Children.map(children, (child, index) => (
          <div className={styles.carouselItem} data-carousel-item key={index}>
            {child}
          </div>
        ))}
      </div>

      <div className={styles.carouselFooter}>
        <p className={styles.carouselHint}>{t('home.carouselHint')}</p>
        <div className={styles.carouselControls}>
          <button
            type="button"
            className={styles.carouselButton}
            onClick={() => scrollByCard(-1)}
            disabled={atStart}
            aria-label={t('home.carouselPrev')}
          >
            ←
          </button>
          <button
            type="button"
            className={styles.carouselButton}
            onClick={() => scrollByCard(1)}
            disabled={atEnd}
            aria-label={t('home.carouselNext')}
          >
            →
          </button>
        </div>
      </div>
    </div>
  );
}
