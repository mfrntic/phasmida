'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import styles from './page.module.css';

export default function GadgetRailSlider({ children }) {
  const railRef = useRef(null);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(true);

  const updateScrollState = useCallback(() => {
    const rail = railRef.current;
    if (!rail) {
      return;
    }

    const maxScrollLeft = rail.scrollWidth - rail.clientWidth;
    setHasOverflow(maxScrollLeft > 4);
    setCanScrollPrev(rail.scrollLeft > 4);
    setCanScrollNext(rail.scrollLeft < maxScrollLeft - 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    window.addEventListener('resize', updateScrollState);
    return () => window.removeEventListener('resize', updateScrollState);
  }, [updateScrollState]);

  const scrollByCards = (direction) => {
    const rail = railRef.current;
    if (!rail) {
      return;
    }

    const amount = Math.max(rail.clientWidth * 0.85, 280);
    rail.scrollBy({
      left: direction * amount,
      behavior: 'smooth',
    });
  };

  return (
    <div className={styles.gadgetRailShell}>
      {hasOverflow && (
        <button
          type="button"
          className={styles.gadgetRailButton}
          onClick={() => scrollByCards(-1)}
          disabled={!canScrollPrev}
          aria-label="Scroll products left"
        >
          <FiChevronLeft aria-hidden="true" />
        </button>
      )}

      <div className={styles.gadgetRailWrap}>
        <div
          ref={railRef}
          className={styles.gadgetRail}
          onScroll={updateScrollState}
        >
          {children}
        </div>
      </div>

      {hasOverflow && (
        <button
          type="button"
          className={styles.gadgetRailButton}
          onClick={() => scrollByCards(1)}
          disabled={!canScrollNext}
          aria-label="Scroll products right"
        >
          <FiChevronRight aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
