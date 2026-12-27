// Shared plumbing: renderer, DOM shell, sizing, pause/resume, disposal.
import {
    AmbientLight, CanvasTexture, DirectionalLight, HemisphereLight, OrthographicCamera,
    Scene, Vector3, WebGLRenderer,
} from '../../vendor/three/three.module.min.js';

const FALLBACK_COLORS = {
    bg: '#0a0f1c', surface: '#111a2b', 'surface-2': '#17233a', border: '#24324a',
    text: '#e8eef7', 'text-muted': '#b3c0d4', accent: '#2dd4bf', 'accent-2': '#60a5fa', warn: '#fbbf24',
};

export function readColors(element) {
    const style = getComputedStyle(element);
    return Object.fromEntries(Object.entries(FALLBACK_COLORS)
        .map(([name, fallback]) => [name, style.getPropertyValue(`--${name}`).trim() || fallback]));
}

export function html(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

export function glowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.25, 'rgba(255,255,255,0.85)');
    gradient.addColorStop(0.55, 'rgba(255,255,255,0.18)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    return new CanvasTexture(canvas);
}

export function createStage(element, { lite, onFail, name }) {
    const root = html('div', `scene-3d scene-3d--${name}`);
    const header = html('div', 'scene-3d__header');
    const view = html('div', 'scene-3d__view');
    const footer = html('div', 'scene-3d__footer');
    const labels = html('div', 'scene-3d__labels');
    root.inert = true;

    const renderer = new WebGLRenderer({ antialias: !lite, alpha: true, powerPreference: 'low-power' });
    renderer.setClearColor(0x000000, 0);
    const canvas = renderer.domElement;
    canvas.className = 'scene-3d__canvas';
    canvas.setAttribute('aria-hidden', 'true');
    view.append(canvas, labels);
    root.append(header, view, footer);
    element.append(root);

    const scene = new Scene();
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    const sun = new DirectionalLight(0xffffff, 1.7);
    sun.position.set(-6, 12, 8);
    scene.add(new AmbientLight(0xffffff, 0.35), new HemisphereLight(0xbcd4ff, 0x0a0f1c, 1.1), sun);

    const abort = new AbortController();
    const size = { width: 0, height: 0 };
    const pointer = { x: 0, y: 0 };
    const projected = new Vector3();
    let frame = 0;
    let visible = false;
    let last = 0;
    let time = 0;
    let onFrame = () => {};
    let onResize = () => {};

    function draw(delta) {
        onFrame(time, delta);
        renderer.render(scene, camera);
    }

    function loop(now) {
        const delta = Math.min((now - last) / 1000, 0.05);
        last = now;
        time += delta;
        draw(delta);
        frame = requestAnimationFrame(loop);
    }

    function update() {
        const run = visible && !document.hidden && size.width > 0;
        if (run && !frame) {
            last = performance.now();
            frame = requestAnimationFrame(loop);
        } else if (!run && frame) {
            cancelAnimationFrame(frame);
            frame = 0;
        }
        element.dataset.sceneRunning = String(Boolean(frame));
    }

    function resize() {
        const width = view.clientWidth;
        const height = view.clientHeight;
        if (!width || !height) return;
        size.width = width;
        size.height = height;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lite ? 1.5 : 2));
        renderer.setSize(width, height, false);
        onResize(width, height);
        draw(0);
        element.classList.add('is-live');
        root.inert = false;
        update();
    }

    const resizeObserver = new ResizeObserver(resize);
    const visibilityObserver = new IntersectionObserver((entries) => {
        visible = entries[entries.length - 1].isIntersecting;
        update();
    });

    document.addEventListener('visibilitychange', update, { signal: abort.signal });
    canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        onFail();
    }, { signal: abort.signal });
    if (!lite) {
        element.addEventListener('pointermove', (event) => {
            const box = element.getBoundingClientRect();
            pointer.x = ((event.clientX - box.left) / box.width) * 2 - 1;
            pointer.y = ((event.clientY - box.top) / box.height) * 2 - 1;
        }, { signal: abort.signal });
        element.addEventListener('pointerleave', () => {
            pointer.x = 0;
            pointer.y = 0;
        }, { signal: abort.signal });
    }

    return {
        element, root, header, view, footer, labels, canvas, scene, camera, size, pointer,
        signal: abort.signal,
        colors: readColors(element),
        lite,

        start(frameCallback, resizeCallback) {
            onFrame = frameCallback;
            onResize = resizeCallback;
            resizeObserver.observe(view);
            visibilityObserver.observe(element);
            resize();
        },

        redraw() {
            if (!frame && size.width) draw(0);
        },

        // World position to CSS pixels inside the view.
        project(position) {
            projected.copy(position).project(camera);
            return {
                x: (projected.x * 0.5 + 0.5) * size.width,
                y: (-projected.y * 0.5 + 0.5) * size.height,
            };
        },

        place(node, position, offsetX = 0, offsetY = 0) {
            const point = this.project(position);
            node.style.transform =
                `translate3d(${(point.x + offsetX).toFixed(1)}px, ${(point.y + offsetY).toFixed(1)}px, 0) translate(-50%, -50%)`;
        },

        destroy() {
            abort.abort();
            cancelAnimationFrame(frame);
            frame = 0;
            resizeObserver.disconnect();
            visibilityObserver.disconnect();
            scene.traverse((object) => {
                object.geometry?.dispose();
                for (const material of [object.material].flat()) {
                    material?.map?.dispose();
                    material?.dispose();
                }
            });
            renderer.dispose();
            if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
            root.remove();
            element.classList.remove('is-live');
            delete element.dataset.sceneRunning;
        },
    };
}
