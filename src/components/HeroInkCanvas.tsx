import React, { useEffect, useRef } from 'react';

export interface HeroInkPointerState {
    x: number;
    y: number;
    px: number;
    py: number;
    down: boolean;
    active: boolean;
    lastMoveTime: number;
    dropQueue: Array<{ x: number; y: number; amt: number; vx?: number; vy?: number }>;
}

interface HeroInkCanvasProps {
    isWhiteTheme: boolean;
    pointerEventRef: React.MutableRefObject<HeroInkPointerState>;
}

interface InkDrop {
    x: number;
    y: number;
    amt: number;
    vx: number;
    vy: number;
    life: number;
}

const VERT_SRC = `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;

void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const NOISE_GLSL = `
float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 x) {
    vec2 i = floor(x);
    vec2 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
    );
}
`;

const ADVECT_FRAG = `#version 300 es
precision highp float;
precision highp sampler2D;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uPrev;
uniform vec2 uRes;
uniform float uAspect;
uniform float uTime;
uniform float uFlow;
uniform float uDecay;
uniform vec4 uMouse;    // xy = uv, z = radius, w = amount
uniform vec2 uMouseVel; // clamped velocity
uniform vec4 uDrops[4]; // xy = uv, z = amount, w = radius
uniform vec2 uDropVel[4];

${NOISE_GLSL}

float field(vec2 p) {
    return noise(p * 1.7 + vec2(0.0, uTime * 0.06))
         + 0.5 * noise(p * 3.4 - vec2(uTime * 0.05, 0.0));
}

vec2 curl(vec2 p) {
    float e = 0.02;
    float a = field(p + vec2(0.0, e));
    float b = field(p - vec2(0.0, e));
    float c = field(p + vec2(e, 0.0));
    float d = field(p - vec2(e, 0.0));
    return vec2(a - b, -(c - d)) / (2.0 * e);
}

void main() {
    vec2 uv = vUv;
    vec2 p = vec2(uv.x * uAspect, uv.y);
    vec2 vel = (curl(p * 1.6) * 0.0017 + curl(p * 4.2 + 7.0) * 0.0005) * uFlow;
    float add = 0.0;

    // Interactive pointer stirring & delicate ink trail
    if (uMouse.z > 0.0) {
        vec2 d = (uv - uMouse.xy) * vec2(uAspect, 1.0);
        float f = exp(-dot(d, d) / max(uMouse.z * uMouse.z, 0.00001));
        vel += uMouseVel * f;
        add += uMouse.w * f;
    }

    // Expanding ink drops (clicks, idle drops, headline nudges)
    for (int i = 0; i < 4; i++) {
        vec4 dr = uDrops[i];
        if (dr.z <= 0.0001) continue;
        vec2 dd = (uv - dr.xy) * vec2(uAspect, 1.0);
        float ff = exp(-dot(dd, dd) / max(dr.w * dr.w, 0.00001));
        vel += uDropVel[i] * ff;
        add += dr.z * ff;
    }

    vec2 src = clamp(uv - vel, vec2(0.0), vec2(1.0));
    vec2 px = 1.0 / uRes;
    float c0 = texture(uPrev, src).r;
    float blur = (
        texture(uPrev, src + vec2(px.x, 0.0)).r +
        texture(uPrev, src - vec2(px.x, 0.0)).r +
        texture(uPrev, src + vec2(0.0, px.y)).r +
        texture(uPrev, src - vec2(0.0, px.y)).r
    ) * 0.25;

    float ink = mix(c0, blur, 0.012 * uFlow);
    ink = ink * uDecay + add;
    outColor = vec4(clamp(ink, 0.0, 2.0), 0.0, 0.0, 1.0);
}
`;

const DISPLAY_FRAG = `#version 300 es
precision highp float;
precision highp sampler2D;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uInk;
uniform vec2 uRes;
uniform float uAspect;
uniform float uTime;
uniform float uFlow;
uniform float uPx;
uniform float uDark; // 0.0 = white/paper theme, 1.0 = black/night theme

${NOISE_GLSL}

float den(vec2 t) {
    return texture(uInk, t).r;
}

float h1(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}

float field(vec2 p) {
    return noise(p * 1.7 + vec2(0.0, uTime * 0.06))
         + 0.5 * noise(p * 3.4 - vec2(uTime * 0.05, 0.0));
}

vec2 curl(vec2 p) {
    float e = 0.02;
    float a = field(p + vec2(0.0, e));
    float b = field(p - vec2(0.0, e));
    float c = field(p + vec2(e, 0.0));
    float d = field(p - vec2(e, 0.0));
    return vec2(a - b, -(c - d)) / (2.0 * e);
}

const vec3 LH = vec3(-0.247, 0.329, 0.911);

float glit(vec2 q, float seed, float dens, vec3 n) {
    vec2 gp = q * uRes / max(uPx * 1.7, 2.2);
    vec2 c = floor(gp) + seed;
    vec2 f = fract(gp) - 0.5;
    float r1 = h1(c);
    float r2 = h1(c + 17.31);
    float r3 = h1(c + 43.7);
    if (r1 > dens) return 0.0;
    vec2 o = (vec2(r2, r3) - 0.5) * 0.4;
    float dm = 1.0 - smoothstep(0.1, 0.42, length(f - o));
    float tw = pow(0.5 + 0.5 * sin(uTime * (1.1 + r3 * 4.0) + r1 * 90.0), 12.0);
    vec3 fN = normalize(n + vec3((r2 - 0.5) * 2.2, (r3 - 0.5) * 2.2, 0.0));
    float hit = pow(max(dot(fN, LH), 0.0), 140.0);
    return dm * (0.3 + 0.55 * r2 + tw * 1.5 + hit * 2.6);
}

void main() {
    vec2 uv = vUv;
    float d = den(uv);
    vec2 e = 1.5 / uRes;
    float gx = den(uv + vec2(e.x, 0.0)) - den(uv - vec2(e.x, 0.0));
    float gy = den(uv + vec2(0.0, e.y)) - den(uv - vec2(0.0, e.y));
    float edge = clamp(length(vec2(gx, gy)) * 6.0, 0.0, 1.0);

    if (uDark > 0.5) {
        // Reference-matched Night & Champagne Glitter shader
        vec3 night = vec3(0.059, 0.059, 0.067); // #0F0F11
        night += 0.016 * (1.0 - smoothstep(0.1, 0.85, length(uv - 0.5) * 1.3));
        night += (noise(uv * vec2(uAspect, 1.0) * 300.0) - 0.5) * 0.01;

        vec2 p = vec2(uv.x * uAspect, uv.y);
        vec2 vel = (curl(p * 1.6) * 0.0017 + curl(p * 4.2 + 7.0) * 0.0005) * uFlow * 36.0;
        vec3 n = normalize(vec3(-gx * 3.0, -gy * 3.0, 0.4));

        float T = 0.7;
        float ph = uTime / T;
        float pa = fract(ph);
        float pb = fract(ph + 0.5);
        float wa = 1.0 - abs(2.0 * pa - 1.0);
        float wb = 1.0 - wa;
        float sa = mod(floor(ph), 61.0) * 7.13;
        float sb = mod(floor(ph + 0.5), 61.0) * 7.13 + 311.7;

        vec2 qa = uv - vel * pa * T;
        vec2 qb = uv - vel * pb * T;
        float cover = 1.0 - exp(-d * 2.0);
        vec3 tint = vec3(0.96, 0.85, 0.64);
        float dens = cover * 0.78;
        float g = glit(qa, sa, dens, n) * wa + glit(qb, sb, dens, n) * wb;

        vec3 col = night + tint * cover * 0.075 + tint * g;
        outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        return;
    }

    // White / paper theme with full-black capillary ink wisps
    vec3 paper = vec3(0.9804, 0.9686, 0.9412); // #FAF7F0
    paper -= 0.022 * smoothstep(0.35, 1.0, length(uv - 0.5) * 1.3);
    paper += (noise(uv * vec2(uAspect, 1.0) * 300.0) - 0.5) * 0.01;

    vec3 thin = vec3(0.16, 0.16, 0.16);
    vec3 thick = vec3(0.0, 0.0, 0.0);
    float cover = 1.0 - exp(-d * 1.75);
    vec3 ink = mix(thin, thick, smoothstep(0.12, 0.78, d));

    vec3 col = mix(paper, ink, cover);
    col -= edge * 0.085 * (1.0 - cover * 0.6);
    outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
    }
    return shader;
}

function buildProgram(
    gl: WebGL2RenderingContext,
    vert: WebGLShader,
    fragSrc: string
): { program: WebGLProgram; uniforms: Record<string, WebGLUniformLocation | null> } | null {
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
    if (!frag) return null;

    const program = gl.createProgram();
    if (!program) {
        gl.deleteShader(frag);
        return null;
    }

    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    gl.deleteShader(frag);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program);
        return null;
    }

    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
        const info = gl.getActiveUniform(program, i);
        if (info) {
            uniforms[info.name] = gl.getUniformLocation(program, info.name);
        }
    }

    return { program, uniforms };
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

const HeroInkCanvas: React.FC<HeroInkCanvasProps> = ({ isWhiteTheme, pointerEventRef }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const themeRef = useRef(isWhiteTheme);
    const renderDisplayRef = useRef<(() => void) | null>(null);

    useEffect(() => {
        themeRef.current = isWhiteTheme;
        renderDisplayRef.current?.();
    }, [isWhiteTheme]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const gl = canvas.getContext('webgl2', {
            alpha: false,
            depth: false,
            stencil: false,
            antialias: false,
            preserveDrawingBuffer: false,
        });
        if (!gl) return;

        const hasFloatBuffer = Boolean(gl.getExtension('EXT_color_buffer_float'));
        const hasHalfFloatBuffer = Boolean(gl.getExtension('EXT_color_buffer_half_float'));
        const useHalfFloat = hasFloatBuffer || hasHalfFloatBuffer;
        if (useHalfFloat) {
            gl.getExtension('OES_texture_float_linear');
        }

        const vert = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
        if (!vert) return;

        const advectProg = buildProgram(gl, vert, ADVECT_FRAG);
        const displayProg = buildProgram(gl, vert, DISPLAY_FRAG);
        gl.deleteShader(vert);

        if (!advectProg || !displayProg) return;

        // Full-screen triangle
        const triBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, triBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, triBuf);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

        const SIM = 0.55;
        const decay = useHalfFloat ? 0.9978 : 0.975;

        let width = canvas.clientWidth || window.innerWidth;
        let height = canvas.clientHeight || window.innerHeight;
        let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        let simW = Math.max(64, Math.floor(width * SIM));
        let simH = Math.max(64, Math.floor(height * SIM));

        const makeRT = (w: number, h: number) => {
            const tex = gl.createTexture() as WebGLTexture;
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

            if (useHalfFloat) {
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
            } else {
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
            }

            const fbo = gl.createFramebuffer() as WebGLFramebuffer;
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
            gl.viewport(0, 0, w, h);
            gl.clearColor(0, 0, 0, 1);
            gl.clear(gl.COLOR_BUFFER_BIT);
            return { tex, fbo };
        };

        let rtA = makeRT(simW, simH);
        let rtB = makeRT(simW, simH);

        const syncSize = () => {
            width = canvas.clientWidth || window.innerWidth;
            height = canvas.clientHeight || window.innerHeight;
            dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            const cw = Math.max(1, Math.round(width * dpr));
            const ch = Math.max(1, Math.round(height * dpr));
            if (canvas.width !== cw || canvas.height !== ch) {
                canvas.width = cw;
                canvas.height = ch;
            }
            const nextSimW = Math.max(64, Math.floor(width * SIM));
            const nextSimH = Math.max(64, Math.floor(height * SIM));
            if (nextSimW !== simW || nextSimH !== simH) {
                simW = nextSimW;
                simH = nextSimH;
                gl.deleteTexture(rtA.tex);
                gl.deleteFramebuffer(rtA.fbo);
                gl.deleteTexture(rtB.tex);
                gl.deleteFramebuffer(rtB.fbo);
                rtA = makeRT(simW, simH);
                rtB = makeRT(simW, simH);
                return true;
            }
            return false;
        };

        syncSize();

        const drops: InkDrop[] = [];
        let dropSlot = 0;

        const pushDrop = (x: number, y: number, amt: number, vx?: number, vy?: number) => {
            const entry: InkDrop = {
                x,
                y,
                amt,
                vx: vx ?? rand(-0.004, 0.004),
                vy: vy ?? rand(-0.006, -0.002),
                life: 1.0,
            };
            if (drops.length < 4) {
                drops.push(entry);
            } else {
                drops[dropSlot] = entry;
                dropSlot = (dropSlot + 1) % 4;
            }
        };

        const prefersReduced =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

        let simTime = 0;
        let nextIdleAt = rand(2.2, 3.6);
        let isVisible = true;

        const dropUniformData = new Float32Array(16);
        const dropVelUniformData = new Float32Array(8);

        const stepSim = (flow: number) => {
            simTime += 1 / 60;

            const ptr = pointerEventRef.current;

            // Process queued drops (clicks, theme drop, headline nudges)
            while (ptr.dropQueue.length > 0) {
                const d = ptr.dropQueue.shift();
                if (d) {
                    pushDrop(d.x, d.y, d.amt, d.vx, d.vy);
                    if (d.amt >= 1.0) {
                        ptr.lastMoveTime = simTime;
                    }
                }
            }

            // Idle auto-drops after >2.5s of no pointer activity
            if (flow > 0 && simTime > nextIdleAt) {
                if (simTime - ptr.lastMoveTime > 2.5) {
                    pushDrop(
                        rand(0.15, 0.85),
                        rand(0.2, 0.8),
                        rand(0.5, 0.9)
                    );
                }
                nextIdleAt = simTime + rand(2.2, 3.6);
            }

            // Mouse stirring & delicate trail
            let mx = 0;
            let my = 0;
            let mRadius = 0;
            let mAmt = 0;
            let mvx = 0;
            let mvy = 0;

            if (flow > 0 && ptr.active) {
                mx = ptr.x / Math.max(1, width);
                my = 1.0 - ptr.y / Math.max(1, height);
                const rawVx = (ptr.x - ptr.px) / Math.max(1, width);
                const rawVy = -(ptr.y - ptr.py) / Math.max(1, height);
                ptr.px = ptr.x;
                ptr.py = ptr.y;

                const push = 0.8;
                mvx = Math.max(-0.03, Math.min(0.03, rawVx)) * push;
                mvy = Math.max(-0.03, Math.min(0.03, rawVy)) * push;

                const speed = Math.hypot(rawVx, rawVy);
                if (speed > 0.0005) {
                    ptr.lastMoveTime = simTime;
                }
                if (ptr.down) {
                    mRadius = 0.035;
                    mAmt = 0.09;
                } else {
                    mRadius = 0.016;
                    mAmt = 0.035 * Math.min(1.0, speed * 40.0);
                }
            }

            // Pack 4-slot drop ring buffer & drift drop center smoothly
            dropUniformData.fill(0);
            dropVelUniformData.fill(0);
            for (let i = 0; i < drops.length; i++) {
                const d = drops[i];
                if (d.life > 0) {
                    const idx4 = i * 4;
                    const idx2 = i * 2;
                    dropUniformData[idx4] = d.x;
                    dropUniformData[idx4 + 1] = d.y;
                    dropUniformData[idx4 + 2] = Math.max(0, d.life) * d.amt * 0.16;
                    dropUniformData[idx4 + 3] = 0.018 + (1 - d.life) * 0.022;
                    dropVelUniformData[idx2] = d.vx;
                    dropVelUniformData[idx2 + 1] = d.vy;
                    d.life = Math.max(0, d.life - 0.02);
                    d.x += d.vx * 0.4;
                    d.y += d.vy * 0.4;
                }
            }

            gl.bindVertexArray(vao);
            gl.useProgram(advectProg.program);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, rtA.tex);
            gl.uniform1i(advectProg.uniforms.uPrev, 0);
            gl.uniform2f(advectProg.uniforms.uRes, simW, simH);
            gl.uniform1f(advectProg.uniforms.uAspect, width / Math.max(1, height));
            gl.uniform1f(advectProg.uniforms.uTime, simTime);
            gl.uniform1f(advectProg.uniforms.uFlow, flow);
            gl.uniform1f(advectProg.uniforms.uDecay, decay);
            gl.uniform4f(advectProg.uniforms.uMouse, mx, my, mRadius, mAmt);
            gl.uniform2f(advectProg.uniforms.uMouseVel, mvx, mvy);
            gl.uniform4fv(advectProg.uniforms['uDrops[0]'], dropUniformData);
            gl.uniform2fv(advectProg.uniforms['uDropVel[0]'], dropVelUniformData);

            gl.bindFramebuffer(gl.FRAMEBUFFER, rtB.fbo);
            gl.viewport(0, 0, simW, simH);
            gl.drawArrays(gl.TRIANGLES, 0, 3);

            const tmp = rtA;
            rtA = rtB;
            rtB = tmp;
        };

        const renderDisplay = () => {
            gl.bindVertexArray(vao);
            gl.useProgram(displayProg.program);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, rtA.tex);
            gl.uniform1i(displayProg.uniforms.uInk, 0);
            gl.uniform2f(displayProg.uniforms.uRes, canvas.width, canvas.height);
            gl.uniform1f(displayProg.uniforms.uAspect, width / Math.max(1, height));
            gl.uniform1f(displayProg.uniforms.uTime, simTime);
            gl.uniform1f(displayProg.uniforms.uFlow, prefersReduced ? 0.0 : 1.0);
            gl.uniform1f(displayProg.uniforms.uPx, dpr);
            gl.uniform1f(displayProg.uniforms.uDark, themeRef.current ? 0.0 : 1.0);

            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        };

        const seedAndSettle = (steps: number) => {
            pushDrop(0.36, 0.6, 0.9, 0.004, -0.002);
            pushDrop(0.66, 0.4, 0.7, -0.003, 0.003);
            for (let i = 0; i < steps; i++) {
                stepSim(prefersReduced ? 0.0 : 1.0);
            }
            renderDisplay();
        };

        renderDisplayRef.current = renderDisplay;
        seedAndSettle(prefersReduced ? 120 : 24);

        const handleThemeDrop = (e: Event) => {
            const custom = e as CustomEvent<{ x: number; y: number }>;
            const detail = custom.detail;
            if (!detail) return;
            const rect = canvas.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            if (detail.y >= rect.top - 80 && detail.y <= rect.bottom + 80) {
                const nx = Math.max(0.05, Math.min(0.95, (detail.x - rect.left) / rect.width));
                const ny = Math.max(0.05, Math.min(0.95, 1.0 - (detail.y - rect.top) / rect.height));
                pushDrop(nx, ny, 1.2);
            }
        };
        window.addEventListener('portfolio:theme-drop', handleThemeDrop);

        const resizeObserver = new ResizeObserver(() => {
            if (syncSize()) {
                seedAndSettle(prefersReduced ? 120 : 24);
            }
        });
        resizeObserver.observe(canvas);

        const intersectionObserver = new IntersectionObserver(
            (entries) => {
                isVisible = entries[0]?.isIntersecting ?? true;
            },
            { threshold: 0.01 }
        );
        intersectionObserver.observe(canvas);

        let lastTime = performance.now();
        let accumulator = 0;
        let rafId = 0;

        const loop = (now: number) => {
            const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
            lastTime = now;

            if (isVisible && !document.hidden) {
                if (prefersReduced) {
                    renderDisplay();
                } else {
                    accumulator += dt;
                    let substeps = 0;
                    const fixedStep = 1 / 60;
                    while (accumulator >= fixedStep && substeps < 3) {
                        stepSim(1.0);
                        accumulator -= fixedStep;
                        substeps++;
                    }
                    renderDisplay();
                }
            }

            if (!prefersReduced) {
                rafId = requestAnimationFrame(loop);
            }
        };

        if (!prefersReduced) {
            rafId = requestAnimationFrame(loop);
        }

        return () => {
            renderDisplayRef.current = null;
            window.removeEventListener('portfolio:theme-drop', handleThemeDrop);
            cancelAnimationFrame(rafId);
            resizeObserver.disconnect();
            intersectionObserver.disconnect();
            gl.deleteTexture(rtA.tex);
            gl.deleteFramebuffer(rtA.fbo);
            gl.deleteTexture(rtB.tex);
            gl.deleteFramebuffer(rtB.fbo);
            gl.deleteProgram(advectProg.program);
            gl.deleteProgram(displayProg.program);
            if (triBuf) gl.deleteBuffer(triBuf);
            if (vao) gl.deleteVertexArray(vao);
        };
    }, [pointerEventRef]);

    return (
        <canvas
            ref={canvasRef}
            aria-hidden="true"
            style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                display: 'block',
                pointerEvents: 'none',
                zIndex: 1,
            }}
        />
    );
};

export default HeroInkCanvas;
