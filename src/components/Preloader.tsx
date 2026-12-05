import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import HeroInkCanvas, { type HeroInkPointerState } from './HeroInkCanvas';

interface PreloaderProps {
    onComplete: () => void;
    theme: 'light' | 'dark';
}

const RACE_IN_EASE = [0.12, 0.92, 0.22, 1] as const;
const RACE_OUT_EASE = [0.65, 0, 0.9, 0.4] as const;
const LETTERS = Array.from("LET'S GOO");

const Preloader: React.FC<PreloaderProps> = ({ onComplete, theme }) => {
    const location = useLocation();
    const isHome = location.pathname === '/';

    const [isComplete, setIsComplete] = useState(false);
    const [needsTap, setNeedsTap] = useState(false);
    const [isTouch] = useState(() =>
        typeof window !== 'undefined' ? window.matchMedia?.('(pointer: coarse)').matches ?? false : false
    );

    // Note: in `src/index.css`, `theme === 'dark'` renders the white (#FAF7F0) paper theme,
    // and `theme === 'light'` renders the black (#1a1a1a) night theme.
    const isWhiteTheme = theme === 'dark';

    const rootRef = useRef<HTMLDivElement>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const hasTriggeredRef = useRef(false);
    const exitTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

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

    const scheduleExit = useCallback((delayMs: number) => {
        if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
        exitTimerRef.current = setTimeout(() => {
            setIsComplete(true);
        }, delayMs);
    }, []);

    useEffect(() => {
        const prefersReduced =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

        const audio = audioRef.current;
        let disposed = false;

        const soundTimer = setTimeout(() => {
            if (!audio || disposed || hasTriggeredRef.current) return;
            audio.volume = 1.0;
            const playPromise = audio.play();
            if (playPromise && typeof playPromise.then === 'function') {
                playPromise
                    .then(() => {
                        if (disposed) return;
                        hasTriggeredRef.current = true;
                        setNeedsTap(false);
                        scheduleExit(prefersReduced ? 350 : 1250);
                    })
                    .catch(() => {
                        if (disposed) return;
                        // Browser blocked unmuted autoplay; hold cleanly for click/tap to play sound & enter
                        setNeedsTap(true);
                    });
            } else {
                hasTriggeredRef.current = true;
                scheduleExit(prefersReduced ? 350 : 1250);
            }
        }, prefersReduced ? 0 : 160);

        return () => {
            disposed = true;
            clearTimeout(soundTimer);
            if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
        };
    }, [scheduleExit]);

    const unlockAndEnter = useCallback(
        (clientX?: number, clientY?: number) => {
            if (hasTriggeredRef.current) return;
            hasTriggeredRef.current = true;
            setNeedsTap(false);

            const audio = audioRef.current;
            if (audio) {
                audio.volume = 1.0;
                audio.currentTime = 0;
                audio.play().catch(() => {});
            }

            if (isHome && clientX !== undefined && clientY !== undefined) {
                window.dispatchEvent(
                    new CustomEvent('portfolio:theme-drop', {
                        detail: { x: clientX, y: clientY },
                    })
                );
            }

            const prefersReduced =
                typeof window !== 'undefined' &&
                window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

            scheduleExit(prefersReduced ? 250 : 850);
        },
        [isHome, scheduleExit]
    );

    useEffect(() => {
        if (!needsTap) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                unlockAndEnter();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [needsTap, unlockAndEnter]);

    const handlePointerMove = useCallback(
        (e: React.PointerEvent<HTMLDivElement>) => {
            if (isHome || e.pointerType === 'touch') return;
            const rect = rootRef.current?.getBoundingClientRect();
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
        },
        [isHome]
    );

    const handleClick = useCallback(
        (e: React.MouseEvent<HTMLDivElement>) => {
            if (needsTap) {
                unlockAndEnter(e.clientX, e.clientY);
                return;
            }
            if (isHome) return;
            const rect = rootRef.current?.getBoundingClientRect();
            if (!rect || rect.width <= 0 || rect.height <= 0) return;
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            pointerEventRef.current.dropQueue.push({
                x: x / rect.width,
                y: 1.0 - y / rect.height,
                amt: 1.1,
                vx: 0,
                vy: 0,
            });
        },
        [isHome, needsTap, unlockAndEnter]
    );

    return (
        <AnimatePresence onExitComplete={onComplete}>
            {!isComplete && (
                <motion.div
                    ref={rootRef}
                    key="smoke-preloader"
                    initial={{ opacity: 1 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.56, ease: RACE_OUT_EASE }}
                    onPointerMove={handlePointerMove}
                    onClick={handleClick}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 2000,
                        overflow: 'hidden',
                        pointerEvents: isHome && !needsTap ? 'none' : 'auto',
                        cursor: needsTap ? 'pointer' : 'default',
                        backgroundColor: isHome ? 'transparent' : 'var(--bg-color)',
                        userSelect: 'none',
                    }}
                >
                    <audio ref={audioRef} src="/lets-goo.mp3" preload="auto" />

                    {/* Non-home routes still get their own ink canvas while loading */}
                    {!isHome && (
                        <HeroInkCanvas isWhiteTheme={isWhiteTheme} pointerEventRef={pointerEventRef} />
                    )}

                    {/* Single centered line: letters race in from left one by one */}
                    <div
                        style={{
                            position: 'relative',
                            zIndex: 4,
                            width: '100%',
                            height: '100%',
                            padding: '0 var(--section-px)',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 'clamp(18px, 3vw, 30px)',
                            pointerEvents: 'none',
                            color: isWhiteTheme ? '#0A0A0C' : '#E9E9E6',
                        }}
                    >
                        <div
                            style={{
                                fontFamily: 'var(--font-primary)',
                                fontSize: 'clamp(36px, 10.2vw, 172px)',
                                fontWeight: 300,
                                lineHeight: 0.95,
                                letterSpacing: '-0.025em',
                                textTransform: 'uppercase',
                                whiteSpace: 'nowrap',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            {LETTERS.map((ch, idx) => (
                                <motion.span
                                    key={idx}
                                    initial={{ x: '-22vw', skewX: -14, opacity: 0 }}
                                    animate={{ x: 0, skewX: 0, opacity: 1 }}
                                    exit={{
                                        x: '22vw',
                                        skewX: 12,
                                        opacity: 0,
                                        transition: {
                                            duration: 0.34,
                                            delay: idx * 0.025,
                                            ease: RACE_OUT_EASE,
                                        },
                                    }}
                                    transition={{
                                        duration: 0.52,
                                        delay: idx * 0.06,
                                        ease: RACE_IN_EASE,
                                    }}
                                    style={{
                                        display: 'inline-block',
                                        whiteSpace: 'pre',
                                        willChange: 'transform, opacity',
                                    }}
                                >
                                    {ch}
                                </motion.span>
                            ))}
                        </div>

                        {/* Click-to-enter cue when autoplay is blocked */}
                        <AnimatePresence>
                            {needsTap && (
                                <motion.div
                                    initial={{ opacity: 0, y: 8 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -6 }}
                                    transition={{ duration: 0.45, delay: 0.45, ease: RACE_IN_EASE }}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '10px',
                                        padding: '9px 20px',
                                        borderRadius: '100px',
                                        border: isWhiteTheme
                                            ? '1px solid rgba(10, 10, 12, 0.25)'
                                            : '1px solid rgba(233, 233, 230, 0.28)',
                                        fontFamily: 'var(--font-primary)',
                                        fontSize: '11px',
                                        fontWeight: 500,
                                        letterSpacing: '0.16em',
                                        textTransform: 'uppercase',
                                    }}
                                >
                                    <motion.span
                                        animate={{ opacity: [0.35, 1, 0.35] }}
                                        transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                                        style={{
                                            width: '6px',
                                            height: '6px',
                                            borderRadius: '50%',
                                            backgroundColor: 'var(--accent-color, #ff4212)',
                                        }}
                                    />
                                    <span>{isTouch ? 'TAP ANYWHERE TO ENTER' : 'CLICK ANYWHERE TO ENTER'}</span>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default Preloader;
