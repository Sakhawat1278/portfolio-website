import type Lenis from 'lenis';

let activeLenis: Lenis | null = null;

export const setLenisInstance = (instance: Lenis | null) => {
    activeLenis = instance;
};

export const getLenisInstance = () => activeLenis;

const easeOutExpo = (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t));

export const smoothScrollTo = (
    target: number | string | HTMLElement,
    options?: { offset?: number; duration?: number }
) => {
    if (activeLenis) {
        activeLenis.scrollTo(target, {
            offset: options?.offset ?? 0,
            duration: options?.duration ?? 1.4,
            easing: easeOutExpo,
        });
        return;
    }

    if (typeof target === 'number') {
        window.scrollTo({ top: target, behavior: 'smooth' });
        return;
    }

    const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
    if (el) {
        const top = el.getBoundingClientRect().top + window.scrollY + (options?.offset ?? 0);
        window.scrollTo({ top, behavior: 'smooth' });
    }
};
