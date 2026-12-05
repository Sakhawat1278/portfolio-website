import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Link, useLocation } from 'react-router-dom';
import ThemeToggle, { type ThemeToggleOrigin } from './ThemeToggle';

interface HeaderProps {
    onOpenMenu: () => void;
    isOpen: boolean;
    theme: 'light' | 'dark';
    onToggleTheme: (origin?: ThemeToggleOrigin) => void;
    isInverted?: boolean;
}

const HEADER_EASE = [0.16, 1, 0.3, 1] as const;

const Header: React.FC<HeaderProps> = ({ onOpenMenu, isOpen, theme, onToggleTheme, isInverted }) => {
    const location = useLocation();
    const isHome = location.pathname === '/';
    const currentLogo = theme === 'light' ? '/New_logo_white.png' : '/New_logo_dark.png';

    const [isVisible, setIsVisible] = useState(true);
    const [inHeroView, setInHeroView] = useState(isHome);
    const lastScrollYRef = useRef(0);

    useEffect(() => {
        const evaluateHeader = (forceShow = false) => {
            const y = Math.max(0, window.scrollY || 0);
            const homeEl = isHome ? document.getElementById('home') : null;
            const heroCutoff = homeEl
                ? Math.max(120, homeEl.offsetHeight - 90)
                : window.innerHeight * 0.85;

            setInHeroView(isHome && y < heroCutoff);

            if (forceShow || y <= 24) {
                setIsVisible(true);
                lastScrollYRef.current = y;
                return;
            }

            const delta = y - lastScrollYRef.current;
            if (delta > 6) {
                setIsVisible(false);
                lastScrollYRef.current = y;
            } else if (delta < -6) {
                setIsVisible(true);
                lastScrollYRef.current = y;
            }
        };

        const handleScroll = () => evaluateHeader(false);
        const rafId = requestAnimationFrame(() => evaluateHeader(true));

        window.addEventListener('scroll', handleScroll, { passive: true });
        window.addEventListener('resize', handleScroll, { passive: true });

        return () => {
            cancelAnimationFrame(rafId);
            window.removeEventListener('scroll', handleScroll);
            window.removeEventListener('resize', handleScroll);
        };
    }, [isHome, location.pathname]);

    const shouldShow = !isInverted && (isOpen || isVisible);
    const showSolidBg = !isOpen && !inHeroView;

    return (
        <motion.header
            role="banner"
            initial={{ opacity: 0, y: -20 }}
            animate={{
                opacity: shouldShow ? 1 : 0,
                y: shouldShow ? 0 : '-100%',
            }}
            transition={{ duration: 0.42, ease: HEADER_EASE }}
            style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                zIndex: 600,
                pointerEvents: 'none',
                color: 'var(--text-color)',
            }}
        >
            <div
                style={{
                    width: '100%',
                    height: 'var(--header-height)',
                    padding: '0 var(--section-px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: showSolidBg ? 'var(--bg-color)' : 'transparent',
                    transition: 'background-color 0.38s cubic-bezier(0.16, 1, 0.3, 1)',
                    pointerEvents: shouldShow ? 'auto' : 'none',
                }}
            >
                {/* Left: Logo */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1 }}>
                    <Link to="/" style={{ display: 'flex', width: 'fit-content' }} aria-label="Go to homepage">
                        <img
                            src={currentLogo}
                            alt="Sakhawat Hossain Sohan - WordPress Expert Logo"
                            width="200"
                            height="42"
                            loading="eager"
                            fetchPriority="high"
                            className="header-logo"
                            style={{ cursor: 'pointer' }}
                        />
                    </Link>
                </div>

                {/* Right Area: Controls */}
                <div
                    className="header-controls"
                    style={{
                        pointerEvents: shouldShow ? 'auto' : 'none',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'flex-end',
                        gap: 'clamp(10px, 3vw, 20px)',
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'clamp(8px, 2vw, 16px)' }}>
                        <ThemeToggle theme={theme} onToggle={onToggleTheme} />

                        <motion.div
                            className="header-menu-button"
                            onClick={onOpenMenu}
                            whileHover={{ opacity: 0.7 }}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '12px',
                                cursor: 'pointer',
                                padding: '8px 0',
                                backgroundColor: 'transparent',
                                color: 'var(--text-color)',
                            }}
                        >
                            <div style={{ width: 'clamp(45px, 6vw, 55px)', overflow: 'hidden' }}>
                                <span
                                    style={{
                                        fontSize: '16px',
                                        fontWeight: 500,
                                        letterSpacing: '-0.01em',
                                        fontFamily: 'var(--font-primary)',
                                        display: 'block',
                                    }}
                                >
                                    {isOpen ? 'Close' : 'Menu'}
                                </span>
                            </div>
                            <motion.div
                                animate={{ rotate: isOpen ? 45 : 0 }}
                                transition={{ duration: 0.6, ease: HEADER_EASE }}
                                style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(2, 4px)',
                                    gap: '5px',
                                    marginTop: '1px',
                                }}
                            >
                                {[...Array(4)].map((_, i) => (
                                    <div
                                        key={i}
                                        style={{
                                            width: '4px',
                                            height: '4px',
                                            borderRadius: '50%',
                                            backgroundColor: 'currentColor',
                                        }}
                                    />
                                ))}
                            </motion.div>
                        </motion.div>
                    </div>
                </div>
            </div>
        </motion.header>
    );
};

export default Header;
