import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import HeroInkCanvas, { type HeroInkPointerState } from '../components/HeroInkCanvas';
import { smoothScrollTo } from '../utils/lenis';

interface HeroProps {
    theme?: 'light' | 'dark';
    isLoading?: boolean;
}

const ROLE_PAIRS: ReadonlyArray<readonly [string, string]> = [
    ['WORDPRESS', 'ENGINEER'],
    ['RAW CODE', 'ARCHITECT'],
    ['FULL-STACK', 'DEVELOPER'],
    ['CREATIVE', 'ALWAYS'],
];

const SLIDE_EASE = [0.16, 1, 0.3, 1] as const;

const Hero: React.FC<HeroProps> = ({ theme = 'light', isLoading = false }) => {
    const [pairIndex, setPairIndex] = useState(0);
    const [isTouch] = useState(() =>
        typeof window !== 'undefined' ? window.matchMedia?.('(pointer: coarse)').matches ?? false : false
    );

    // Note: in `src/index.css`, `theme === 'dark'` renders the white (#FAF7F0) paper theme,
    // and `theme === 'light'` renders the black (#1a1a1a) night theme.
    const isWhiteTheme = theme === 'dark';

    const sectionRef = useRef<HTMLElement>(null);
    const centerRef = useRef<HTMLDivElement>(null);
    const liftRafRef = useRef<number>(0);
    const liftPosRef = useRef<{ x: number; y: number }>({ x: -10000, y: -10000 });

    const pointerEventRef = useRef<HeroInkPointerState>({
        x: 0,
        y: 0,
        px: 0,
        py: 0,
        down: false,
        active: false,
        lastMoveTime: 0,
        dropQueue: [],
    });

    useEffect(() => {
        if (isLoading) return;
        const prefersReduced =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (prefersReduced) return;

        const timer = setInterval(() => {
            setPairIndex((prev) => (prev + 1) % ROLE_PAIRS.length);
            // Nudge ink gently behind the rotating headline just like the reference site
            pointerEventRef.current.dropQueue.push({
                x: 0.22 + Math.random() * 0.56,
                y: 0.36 + Math.random() * 0.28,
                amt: 0.9,
            });
        }, 3800);

        return () => clearInterval(timer);
    }, [isLoading]);

    // Allow pointer movement to stir the smoke canvas even while the preloader overlay awaits click-to-enter
    useEffect(() => {
        if (!isLoading) return;
        const onWindowPointerMove = (e: PointerEvent) => {
            if (e.pointerType === 'touch') return;
            const rect = sectionRef.current?.getBoundingClientRect();
            if (!rect) return;
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const ptr = pointerEventRef.current;

            if (!ptr.active) {
                ptr.px = x;
                ptr.py = y;
            }
            ptr.x = x;
            ptr.y = y;
            ptr.active = true;
        };
        window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
        return () => window.removeEventListener('pointermove', onWindowPointerMove);
    }, [isLoading]);

    useEffect(() => {
        const handlePointerUp = () => {
            pointerEventRef.current.down = false;
        };
        window.addEventListener('pointerup', handlePointerUp);
        window.addEventListener('pointercancel', handlePointerUp);
        return () => {
            window.removeEventListener('pointerup', handlePointerUp);
            window.removeEventListener('pointercancel', handlePointerUp);
            if (liftRafRef.current) cancelAnimationFrame(liftRafRef.current);
        };
    }, []);

    const runLetterLift = useCallback(() => {
        liftRafRef.current = 0;
        const container = centerRef.current;
        if (!container) return;
        const letters = container.querySelectorAll<HTMLSpanElement>('.rl');
        if (letters.length === 0) return;

        const firstLine = container.querySelector<HTMLElement>('.vandana-mega-line');
        const fs = firstLine ? parseFloat(getComputedStyle(firstLine).fontSize) || 120 : 120;
        const mx = liftPosRef.current.x;
        const my = liftPosRef.current.y;

        letters.forEach((el) => {
            const b = el.getBoundingClientRect();
            const dx = b.left + b.width / 2 - mx;
            const dy = b.top + b.height / 2 - my;
            const d = Math.sqrt(dx * dx + dy * dy);
            const k = Math.exp((-d * d) / (fs * fs * 1.6));
            el.style.translate = `${((dx / (d + 1)) * k * fs * 0.08).toFixed(1)}px ${(-k * fs * 0.14).toFixed(1)}px`;
        });
    }, []);

    const handlePointerMove = useCallback(
        (e: React.PointerEvent<HTMLElement>) => {
            if (e.pointerType === 'touch') return;
            const rect = sectionRef.current?.getBoundingClientRect();
            if (!rect) return;
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const ptr = pointerEventRef.current;

            if (!ptr.active) {
                ptr.px = x;
                ptr.py = y;
            }
            ptr.x = x;
            ptr.y = y;
            ptr.active = true;

            liftPosRef.current.x = e.clientX;
            liftPosRef.current.y = e.clientY;
            if (!liftRafRef.current) {
                liftRafRef.current = requestAnimationFrame(runLetterLift);
            }
        },
        [runLetterLift]
    );

    const handlePointerLeave = useCallback(() => {
        pointerEventRef.current.active = false;
        pointerEventRef.current.down = false;
        liftPosRef.current.x = -10000;
        liftPosRef.current.y = -10000;
        if (!liftRafRef.current) {
            liftRafRef.current = requestAnimationFrame(runLetterLift);
        }
    }, [runLetterLift]);

    const handlePointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('a, button')) return;
        const rect = sectionRef.current?.getBoundingClientRect();
        if (!rect || rect.width <= 0 || rect.height <= 0) return;

        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const ptr = pointerEventRef.current;

        if (e.pointerType !== 'touch') {
            ptr.down = true;
            ptr.x = x;
            ptr.y = y;
            ptr.px = x;
            ptr.py = y;
            ptr.active = true;
        }
        ptr.dropQueue.push({
            x: x / rect.width,
            y: 1.0 - y / rect.height,
            amt: 1.2,
            vx: 0,
            vy: 0,
        });
    }, []);

    const scrollToNext = useCallback(() => {
        const aboutEl = document.getElementById('about');
        if (aboutEl) {
            smoothScrollTo(aboutEl);
        } else {
            smoothScrollTo(window.innerHeight);
        }
    }, []);

    const [topWord, bottomWord] = ROLE_PAIRS[pairIndex];

    const hintText = isTouch
        ? isWhiteTheme
            ? 'Tap to drop some ink.'
            : 'Tap to drop some sparkle.'
        : isWhiteTheme
          ? 'Move to stir the ink. Click to drop more.'
          : 'Move to stir the sparkle. Click to drop more.';

    return (
        <section
            ref={sectionRef}
            id="home"
            className="hero-section vandana-hero"
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onPointerDown={handlePointerDown}
            style={{
                position: 'relative',
                width: '100%',
                height: '100svh',
                minHeight: '560px',
                backgroundColor: 'var(--bg-color)',
                paddingTop: 'var(--header-height)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                overflow: 'hidden',
                touchAction: 'pan-y',
                borderBottom: '1px solid var(--border-color)',
                userSelect: 'none',
            }}
        >
            {/* Reference-accurate Curl Advection + Capillary Edge WebGL2 Ink Canvas */}
            <HeroInkCanvas isWhiteTheme={isWhiteTheme} pointerEventRef={pointerEventRef} />

            {/* Visually hidden accessible H1 */}
            <h1 className="sr-only">
                Sakhawat Hossain Sohan, WordPress Expert, Raw Code Engineer and CMS Leader at Kodevio Limited in Dhaka, Bangladesh
            </h1>

            {/* Centerpiece: Rotating Staggered Mega Typography (with difference blend inversion on paper theme) */}
            <div
                ref={centerRef}
                aria-hidden="true"
                className="vandana-hero-center"
                style={{
                    position: 'relative',
                    zIndex: 4,
                    flex: 1,
                    width: '100%',
                    padding: 'clamp(16px, 3vw, 36px) var(--section-px)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                    color: isWhiteTheme ? '#FFFFFF' : '#E9E9E6',
                    mixBlendMode: isWhiteTheme ? 'difference' : 'normal',
                }}
            >
                <div
                    style={{
                        width: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 'clamp(6px, 1.4vw, 18px)',
                    }}
                >
                    {/* Line 1: Comes from front into left position on load, then rotates cleanly */}
                    <motion.div
                        initial={{ opacity: 0, scale: 1.24, filter: 'blur(8px)' }}
                        animate={
                            !isLoading
                                ? { opacity: 1, scale: 1, filter: 'blur(0px)' }
                                : { opacity: 0, scale: 1.24, filter: 'blur(8px)' }
                        }
                        transition={{ duration: 0.95, delay: 0.08, ease: SLIDE_EASE }}
                        style={{
                            alignSelf: 'flex-start',
                            maxWidth: '100%',
                            transformOrigin: 'left center',
                        }}
                    >
                        <div style={{ overflow: 'hidden' }}>
                            <AnimatePresence mode="wait">
                                <motion.div
                                    key={topWord}
                                    initial={{ y: '105%', opacity: 0 }}
                                    animate={{ y: '0%', opacity: 1 }}
                                    exit={{ y: '-105%', opacity: 0 }}
                                    transition={{ duration: 0.6, ease: SLIDE_EASE }}
                                    className="vandana-mega-line"
                                >
                                    {Array.from(topWord).map((ch, idx) => (
                                        <span key={idx} className="rl">
                                            {ch}
                                        </span>
                                    ))}
                                </motion.div>
                            </AnimatePresence>
                        </div>
                    </motion.div>

                    {/* Line 2: Comes from front into right-aligned staggered position with delay */}
                    <motion.div
                        initial={{ opacity: 0, scale: 1.24, filter: 'blur(8px)' }}
                        animate={
                            !isLoading
                                ? { opacity: 1, scale: 1, filter: 'blur(0px)' }
                                : { opacity: 0, scale: 1.24, filter: 'blur(8px)' }
                        }
                        transition={{ duration: 0.95, delay: 0.26, ease: SLIDE_EASE }}
                        style={{
                            alignSelf: 'flex-end',
                            maxWidth: '100%',
                            transformOrigin: 'right center',
                        }}
                    >
                        <div style={{ overflow: 'hidden' }}>
                            <AnimatePresence mode="wait">
                                <motion.div
                                    key={bottomWord}
                                    initial={{ y: '105%', opacity: 0 }}
                                    animate={{ y: '0%', opacity: 1 }}
                                    exit={{ y: '-105%', opacity: 0 }}
                                    transition={{ duration: 0.6, delay: 0.07, ease: SLIDE_EASE }}
                                    className="vandana-mega-line vandana-mega-line-right"
                                >
                                    {Array.from(bottomWord).map((ch, idx) => (
                                        <span key={idx} className="rl">
                                            {ch}
                                        </span>
                                    ))}
                                </motion.div>
                            </AnimatePresence>
                        </div>
                    </motion.div>
                </div>
            </div>

            {/* Bottom Perimeter Anchors (arrive smoothly from front after headline) */}
            <motion.div
                initial={{ opacity: 0, scale: 1.08, y: 10 }}
                animate={
                    !isLoading
                        ? { opacity: 1, scale: 1, y: 0 }
                        : { opacity: 0, scale: 1.08, y: 10 }
                }
                transition={{ duration: 0.85, delay: 0.42, ease: SLIDE_EASE }}
                className="vandana-hero-bottom"
                style={{
                    position: 'relative',
                    zIndex: 5,
                    width: '100%',
                    padding: '0 var(--section-px) clamp(20px, 3vw, 38px)',
                    color: isWhiteTheme ? '#FFFFFF' : 'var(--text-color)',
                    mixBlendMode: isWhiteTheme ? 'difference' : 'normal',
                }}
            >
                {/* Bottom-Left: Role & Location */}
                <div className="vandana-hero-meta">
                    <div>CMS LEADER AT KODEVIO LIMITED</div>
                    <div style={{ opacity: 0.72 }}>DHAKA, BANGLADESH</div>
                </div>

                {/* Bottom-Center: Interactive Prompt */}
                <div className="vandana-hero-hint">{hintText}</div>

                {/* Bottom-Right: Works link & Scroll Cue */}
                <div className="vandana-hero-actions">
                    <Link to="/works" className="vandana-hero-link">
                        WORKS ↗
                    </Link>
                    <button type="button" onClick={scrollToNext} className="vandana-hero-scroll">
                        SCROLL ↓
                    </button>
                </div>
            </motion.div>
        </section>
    );
};

export default Hero;
