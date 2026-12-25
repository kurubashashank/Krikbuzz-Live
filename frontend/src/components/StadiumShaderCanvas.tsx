import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { getMatchTheme } from '../lib/themeUtils';
import { useAppStore } from '../store/useAppStore';

/**
 * Subtle deep-navy ambient stadium atmosphere behind all pages,
 * smoothly reacting to the active match's team jersey colors.
 */
export const StadiumShaderCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const match = useAppStore((s) => s.match);
  const colorRef = useRef({
    primary: '#EF4444',
    secondary: '#38BDF8',
  });

  useEffect(() => {
    const theme = getMatchTheme(match);
    const el = containerRef.current;
    if (!el) return;

    const state = colorRef.current;
    gsap.to(state, {
      primary: theme.primary,
      secondary: theme.secondary,
      duration: 0.8,
      onUpdate: () => {
        el.style.background = `radial-gradient(circle at 18% 12%, ${state.primary}18 0%, transparent 45%), radial-gradient(circle at 82% 18%, ${state.secondary}18 0%, transparent 45%), #060a17`;
      },
    });
  }, [match]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none bg-[#060a17]"
    />
  );
};
