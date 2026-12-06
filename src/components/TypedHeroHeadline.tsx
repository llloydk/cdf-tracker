import React, { useEffect, useRef, useState } from 'react';

interface TypedHeroHeadlineProps {
  constScope: string | null;
  prefixText?: string;
  highlightText?: string;
  connectorText?: string;
  liveSuffix?: string;
  possessiveSuffix?: string;
}

const DEFAULT_PREFIX = 'Track ';
const DEFAULT_HIGHLIGHT = 'every single Kwacha';
const DEFAULT_CONNECTOR = ' of ';
const DEFAULT_LIVE_SUFFIX = ' CDF live';

export const TypedHeroHeadline: React.FC<TypedHeroHeadlineProps> = React.memo(({
  constScope,
  prefixText = DEFAULT_PREFIX,
  highlightText = DEFAULT_HIGHLIGHT,
  connectorText = DEFAULT_CONNECTOR,
  liveSuffix = DEFAULT_LIVE_SUFFIX,
  possessiveSuffix = "'s",
}) => {
  const cleanConstScope = constScope?.trim() || '';
  const targetPlace = cleanConstScope
    ? `${cleanConstScope}${possessiveSuffix}`
    : `Zambia${possessiveSuffix}`;
  const targetFull = `${prefixText}${highlightText}${connectorText}${targetPlace}${liveSuffix}`;

  const [displayed, setDisplayed] = useState<string>(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return targetFull;
    }
    return '';
  });
  const [showCursor, setShowCursor] = useState<boolean>(false);
  const displayedRef = useRef<string>(displayed);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      displayedRef.current = targetFull;
      setDisplayed(targetFull);
      setShowCursor(false);
      return;
    }

    let timerId: number | null = null;
    let settleTimerId: number | null = null;
    let cancelled = false;
    let wasDeleting = false;

    setShowCursor(true);

    const step = () => {
      if (cancelled) return;
      const current = displayedRef.current;

      if (!targetFull.startsWith(current)) {
        wasDeleting = true;
        const next = current.slice(0, -1);
        displayedRef.current = next;
        setDisplayed(next);
        timerId = window.setTimeout(step, 55);
        return;
      }

      if (wasDeleting) {
        wasDeleting = false;
        timerId = window.setTimeout(step, 220);
        return;
      }

      if (current.length < targetFull.length) {
        const nextChar = targetFull.charAt(current.length);
        const next = targetFull.slice(0, current.length + 1);
        displayedRef.current = next;
        setDisplayed(next);
        timerId = window.setTimeout(step, nextChar === ' ' ? 130 : 85);
        return;
      }

      settleTimerId = window.setTimeout(() => {
        if (!cancelled) setShowCursor(false);
      }, 1500);
    };

    timerId = window.setTimeout(step, 180);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (settleTimerId !== null) window.clearTimeout(settleTimerId);
    };
  }, [targetFull]);

  const part1 = displayed.slice(0, prefixText.length);
  const part2 = displayed.slice(prefixText.length, prefixText.length + highlightText.length);
  const part3 = displayed.slice(prefixText.length + highlightText.length);

  return (
    <h2
      aria-label={targetFull}
      className="font-serif font-bold text-2xl sm:text-3xl md:text-[32px] leading-tight text-balance min-h-[2.5em] sm:min-h-[2.4em]"
    >
      <span aria-hidden="true">
        {part1}
        {part2 && <span className="text-emerald-400">{part2}</span>}
        {part3}
        {showCursor && (
          <span className="inline-block w-[2px] h-[0.92em] bg-emerald-400 align-[-0.1em] ml-0.5 animate-caret-blink" />
        )}
      </span>
    </h2>
  );
});
