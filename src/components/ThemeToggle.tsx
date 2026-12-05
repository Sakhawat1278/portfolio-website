import React, { useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';

export interface ThemeToggleOrigin {
    x: number;
    y: number;
}

interface ThemeToggleProps {
    theme: 'light' | 'dark';
    onToggle: (origin?: ThemeToggleOrigin) => void;
    size?: number;
    className?: string;
    style?: React.CSSProperties;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

const ThemeToggle: React.FC<ThemeToggleProps> = ({ theme, onToggle, className, style }) => {
    const trackRef = useRef<HTMLSpanElement>(null);
    const knobRef = useRef<HTMLSpanElement>(null);
    const bitsRef = useRef<HTMLDivElement>(null);

    // In `src/index.css`, `theme === 'light'` is the dark (#1a1a1a) night theme,
    // and `theme === 'dark'` is the white (#FAF7F0) paper theme.
    const isNight = theme === 'light';

    const spawnBurst = useCallback((toNight: boolean) => {
        const prefersReduced =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (prefersReduced || !Element.prototype.animate) return;

        const knob = knobRef.current;
        const bitsHost = bitsRef.current;
        if (!knob || !bitsHost) return;

        knob.animate(
            [
                { scale: '1 1' },
                { scale: '1.5 0.7', offset: 0.35 },
                { scale: '0.86 1.14', offset: 0.7 },
                { scale: '1 1' },
            ],
            { duration: 720, easing: 'ease-out' }
        );

        const k = knob.getBoundingClientRect();
        const shift = window.innerWidth <= 640 ? 24 : 30;
        const cx = k.left + k.width / 2 + (toNight ? shift : -shift);
        const cy = k.top + k.height / 2;

        for (let i = 0; i < 18; i++) {
            const s = document.createElement('i');
            const a = rand(0, Math.PI * 2);
            const dist = rand(26, 78);
            const isStar = toNight && i % 4 === 0;
            const sz = toNight ? (isStar ? rand(7, 11) : rand(2, 5)) : rand(3, 8);

            s.className = `tgl-bit${toNight ? ` sv${isStar ? ' star' : ''}` : ''}`;
            s.style.cssText = `left:${cx}px;top:${cy}px;width:${sz}px;height:${sz}px;`;
            bitsHost.appendChild(s);

            const dx = Math.cos(a) * dist;
            const dy = Math.sin(a) * dist * 0.8 - (toNight ? 18 : 6);
            const center = 'translate(-50%, -50%) ';

            const keyframes = toNight
                ? [
                      { transform: `${center}scale(0)`, opacity: 1 },
                      {
                          transform: `${center}translate(${dx}px, ${dy}px) scale(1) rotate(60deg)`,
                          opacity: 1,
                          offset: 0.55,
                      },
                      {
                          transform: `${center}translate(${dx * 1.25}px, ${dy * 1.25 - 6}px) scale(0) rotate(120deg)`,
                          opacity: 0,
                      },
                  ]
                : [
                      { transform: `${center}scale(0.3)`, opacity: 1 },
                      {
                          transform: `${center}translate(${dx * 0.8}px, ${dy - 14}px) scale(1)`,
                          opacity: 1,
                          offset: 0.35,
                      },
                      {
                          transform: `${center}translate(${dx}px, ${dy + 46}px) scale(0.7)`,
                          opacity: 0,
                      },
                  ];

            const anim = s.animate(keyframes, {
                duration: rand(650, 1050),
                easing: toNight ? 'cubic-bezier(0.2, 0.7, 0.2, 1)' : 'cubic-bezier(0.3, 0.1, 0.6, 1)',
                fill: 'forwards',
            });
            anim.onfinish = () => s.remove();
        }
    }, []);

    const handleClick = useCallback(() => {
        const rect = trackRef.current?.getBoundingClientRect();
        const origin: ThemeToggleOrigin | undefined = rect
            ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
            : undefined;

        const toNight = !isNight;
        spawnBurst(toNight);

        if (origin) {
            const prefersReduced =
                typeof window !== 'undefined' &&
                window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            window.setTimeout(
                () => {
                    window.dispatchEvent(
                        new CustomEvent('portfolio:theme-drop', {
                            detail: origin,
                        })
                    );
                },
                prefersReduced ? 0 : 260
            );
        }

        onToggle(origin);
    }, [isNight, onToggle, spawnBurst]);

    return (
        <>
            <button
                type="button"
                role="switch"
                aria-checked={isNight}
                aria-label={isNight ? 'Switch back to paper light theme' : 'Switch to dark sparkle theme'}
                onClick={handleClick}
                className={`tgl-pill${isNight ? ' is-night' : ''}${className ? ` ${className}` : ''}`}
                style={style}
            >
                <span className="tgl-say">
                    {isNight ? 'BACK TO PAPER' : 'ADD SOME SPARKLE'}
                </span>

                <span ref={trackRef} className="tgl-track">
                    <span className="tgl-dots" aria-hidden="true">
                        {/* Sparkle dots on the right in paper mode */}
                        <span
                            className="tgl-dot"
                            style={{
                                width: '4px',
                                height: '4px',
                                right: '11px',
                                top: '9px',
                                opacity: isNight ? 0 : 0.75,
                                transform: isNight ? 'scale(0)' : 'scale(1)',
                            }}
                        />
                        <span
                            className="tgl-dot"
                            style={{
                                width: '3px',
                                height: '3px',
                                right: '18px',
                                top: '17px',
                                opacity: isNight ? 0 : 0.55,
                                transform: isNight ? 'scale(0)' : 'scale(1)',
                            }}
                        />
                        <span
                            className="tgl-dot"
                            style={{
                                width: '3px',
                                height: '3px',
                                right: '9px',
                                bottom: '8px',
                                opacity: isNight ? 0 : 0.6,
                                transform: isNight ? 'scale(0)' : 'scale(1)',
                            }}
                        />
                        {/* Single dot on the left in night mode */}
                        <span
                            className="tgl-dot"
                            style={{
                                width: '4px',
                                height: '4px',
                                left: '12px',
                                top: '50%',
                                marginTop: '-2px',
                                opacity: isNight ? 0.7 : 0,
                                transform: isNight ? 'scale(1)' : 'scale(0)',
                            }}
                        />
                    </span>

                    <span ref={knobRef} className="tgl-knob" aria-hidden="true" />
                </span>
            </button>

            {typeof document !== 'undefined' &&
                createPortal(<div ref={bitsRef} className="tgl-bits" aria-hidden="true" />, document.body)}
        </>
    );
};

export default ThemeToggle;
