import React, { useState, useEffect, useRef, useCallback } from 'react';
import { flushSync } from 'react-dom';
import Header from './components/Header';
import Menu from './components/Menu';
import Preloader from './components/Preloader';
import type { ThemeToggleOrigin } from './components/ThemeToggle';
import Lenis from 'lenis';
import { AnimatePresence } from 'framer-motion';
import { SpeedInsights } from "@vercel/speed-insights/react";
import AppRoutes from './AppRoutes';

import ScrollToTop from './components/ScrollToTop';
import { setLenisInstance } from './utils/lenis';

const App: React.FC = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('portfolio-theme');
    return (saved as 'light' | 'dark') || 'light';
  });
  const [isLoading, setIsLoading] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.location.pathname === '/' : false
  );

  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenisRef.current = lenis;
    setLenisInstance(lenis);

    let rafId: number;
    function raf(time: number) {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    }
    rafId = requestAnimationFrame(raf);

    return () => {
      lenis.destroy();
      cancelAnimationFrame(rafId);
      lenisRef.current = null;
      setLenisInstance(null);
    };
  }, []);

  // Lock scroll while preloader or menu is open
  useEffect(() => {
    if (isMenuOpen || isLoading) {
      document.body.style.overflow = 'hidden';
      lenisRef.current?.stop();
    } else {
      document.body.style.overflow = 'unset';
      lenisRef.current?.start();
    }
  }, [isMenuOpen, isLoading]);

  const toggleMenu = () => setIsMenuOpen(prev => !prev);

  const toggleTheme = useCallback(
    (origin?: ThemeToggleOrigin) => {
      const nextTheme = theme === 'light' ? 'dark' : 'light';
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      const docWithTransition = document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> };
      };

      if (prefersReduced || !docWithTransition.startViewTransition) {
        setTheme(nextTheme);
        return;
      }

      const x = origin?.x ?? window.innerWidth - 96;
      const y = origin?.y ?? 44;
      const r = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const transition = docWithTransition.startViewTransition(() => {
        flushSync(() => {
          setTheme(nextTheme);
        });
        document.documentElement.setAttribute('data-theme', nextTheme);
        localStorage.setItem('portfolio-theme', nextTheme);
      });

      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${r}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 1100,
              easing: 'cubic-bezier(0.7, 0, 0.2, 1)',
              pseudoElement: '::view-transition-new(root)',
            }
          );
        })
        .catch(() => {});
    },
    [theme]
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('portfolio-theme', theme);
  }, [theme]);

  return (
    <div className="smooth-scroll-wrapper" style={{ width: '100%', backgroundColor: 'var(--bg-color)' }}>
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <AnimatePresence>
        {isLoading && (
          <Preloader theme={theme} onComplete={() => setIsLoading(false)} />
        )}
      </AnimatePresence>

      <div>
        <Header
          onOpenMenu={toggleMenu}
          isOpen={isMenuOpen}
          theme={theme}
          onToggleTheme={toggleTheme}
          isInverted={isLoading}
        />
        <Menu isOpen={isMenuOpen} onClose={toggleMenu} theme={theme} />

        <AppRoutes isLoading={isLoading} theme={theme} />
      </div>
      <ScrollToTop theme={theme} />
      <SpeedInsights />
    </div>
  );
};

export default App;
