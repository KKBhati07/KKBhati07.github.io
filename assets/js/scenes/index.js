// Decides whether 3D should run. Nothing heavy is imported until it should.
const SCENES = {
    'system-map': () => import('./system-map.js'),
    'route-planner': () => import('./route-planner.js'),
    'call-flow': () => import('./call-flow.js'),
};

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const active = new Map();
const pending = new Map();
let webglSupport;

function hasWebGL() {
    if (webglSupport === undefined) {
        const gl = document.createElement('canvas').getContext('webgl2');
        webglSupport = Boolean(gl);
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
    }
    return webglSupport;
}

function allowed() {
    if (reducedMotion.matches || navigator.connection?.saveData) return false;
    if (navigator.deviceMemory !== undefined && navigator.deviceMemory <= 2) return false;
    return hasWebGL();
}

function whenIdle(callback) {
    const run = () => {
        if ('requestIdleCallback' in window) requestIdleCallback(callback, { timeout: 1500 });
        else setTimeout(callback, 200);
    };
    if (document.readyState === 'complete') run();
    else window.addEventListener('load', run, { once: true });
}

async function start(element) {
    try {
        const scene = await SCENES[element.dataset.scene]();
        if (!allowed() || active.has(element)) return;
        const lite = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
        const stage = scene.mount(element, {
            lite,
            onFail: () => stop(element),
        });
        active.set(element, stage);
    } catch (error) {
        // The still fallback remains on screen.
        console.warn('3D scene not started:', error);
    }
}

function stop(element) {
    active.get(element)?.destroy();
    active.delete(element);
}

function watch(element) {
    if (!SCENES[element.dataset.scene] || pending.has(element) || active.has(element)) return;
    const observer = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        whenIdle(async () => {
            if (pending.get(element) !== observer) return;
            await start(element);
            pending.delete(element);
        });
    }, { rootMargin: '200px' });
    pending.set(element, observer);
    observer.observe(element);
}

function init() {
    if (allowed()) document.querySelectorAll('[data-scene]').forEach(watch);
}

reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) {
        pending.forEach((observer) => observer.disconnect());
        pending.clear();
        [...active.keys()].forEach(stop);
    } else {
        init();
    }
});

init();
