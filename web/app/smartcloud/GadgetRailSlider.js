'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import styles from './page.module.css';

export default function GadgetRailSlider({ children, variant = 'default', tone = 'dark' }) {
  const railRef = useRef(null);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(true);
  const isFeatured = variant === 'featured';
  const isLightTone = tone === 'light';
  const shellClassName = isFeatured ? styles.featuredRailShell : styles.gadgetRailShell;
  const wrapClassName = isFeatured ? styles.featuredRailWrap : styles.gadgetRailWrap;
  const railClassName = isFeatured ? styles.featuredRail : styles.gadgetRail;
  const baseButtonClassName = isFeatured ? styles.featuredRailButton : styles.gadgetRailButton;
  const buttonClassName = `${baseButtonClassName} ${isLightTone ? styles.railButtonLight : ''}`.trim();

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
    <div className={shellClassName}>
      {hasOverflow && (
        <button
          type="button"
          className={buttonClassName}
          onClick={() => scrollByCards(-1)}
          disabled={!canScrollPrev}
          aria-label="Scroll products left"
        >
          <FiChevronLeft aria-hidden="true" />
        </button>
      )}

      <div className={wrapClassName}>
        <div
          ref={railRef}
          className={railClassName}
          onScroll={updateScrollState}
        >
          {children}
        </div>
      </div>

      {hasOverflow && (
        <button
          type="button"
          className={buttonClassName}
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
