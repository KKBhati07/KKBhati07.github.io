// MarketMate as a small isometric diagram. Edges follow the mm-infra architecture notes.
import {
    AdditiveBlending, BoxGeometry, BufferGeometry, CylinderGeometry, EdgesGeometry, Float32BufferAttribute,
    Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry,
    QuadraticBezierCurve3, Raycaster, Sprite, SpriteMaterial, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from '../../vendor/three/three.module.min.js';
import { createStage, glowTexture, html } from './stage.js';

const AZIMUTH = -Math.PI / 6;
const ELEVATION = 0.64;

// u and v are screen-aligned positions; they are converted to the ground plane below.
// Labels hang under their node, and no two edges cross: keep both true when moving things.
const NODES = [
    { id: 'app', label: 'Main app', layer: 'Apps', u: -1.4, v: 4, tone: 'accent-2',
        text: 'Angular SSR. REST to the API, WebSocket to chat, presigned upload to S3.' },
    { id: 'admin', label: 'Admin panel', layer: 'Apps', u: 2.2, v: 2.7, tone: 'accent-2',
        text: 'Admin web app. Calls the API over REST.' },
    { id: 'chat', label: 'Chat', layer: 'Services', u: -2.9, v: -0.1, tone: 'accent',
        text: 'NestJS, over WebSocket. Checks sessions in Redis; asks the API if none is usable.' },
    { id: 'api', label: 'API', layer: 'Services', u: 0.7, v: -0.1, tone: 'accent',
        text: 'Spring Boot. PostgreSQL data, Redis cache, SES email. Signs S3 uploads.' },
    { id: 'redis', label: 'Redis', layer: 'Data', u: -1.1, v: -2, tone: 'warn',
        text: 'Session cache, plus category and location caches for the API.' },
    { id: 'postgres', label: 'PostgreSQL', layer: 'Data', u: -1.1, v: -4.3, tone: 'accent-2',
        text: 'marketmate for the API, mm_chat for chat. Session source of truth on a Redis miss.' },
    { id: 's3', label: 'S3', layer: 'AWS', u: 4.3, v: 4, tone: 'warn',
        text: 'Stores images. Presigned browser uploads; the API uploads profile images if those fail.' },
    { id: 'ses', label: 'SES', layer: 'AWS', u: 4.3, v: 0.2, tone: 'warn',
        text: 'Sends the API\u2019s OTP and notification email.' },
    { id: 'prometheus', label: 'Prometheus', layer: 'Monitoring', u: 1.9, v: -2.7, tone: 'text-muted',
        text: 'Scrapes metrics from the API. It does not monitor chat.' },
    { id: 'grafana', label: 'Grafana', layer: 'Monitoring', u: 4.3, v: -2.7, tone: 'text-muted',
        text: 'Dashboards that query Prometheus.' },
];

const LAYERS = [
    { label: 'Apps', u: -3, v: 4.2 },
    { label: 'Services', u: -3.25, v: 1.6 },
    { label: 'Data', u: -3.2, v: -4.3 },
    { label: 'AWS', u: 4.9, v: 2 },
    { label: 'Monitoring', u: 3.1, v: -4.3 },
];

// kind: request (solid), fallback (dashed), monitor (dotted). bend shifts the curve sideways (u, v).
const EDGES = [
    { from: 'app', to: 'api' },
    { from: 'admin', to: 'api' },
    { from: 'app', to: 'chat' },
    { from: 'api', to: 'postgres', bend: [1, 0] },
    { from: 'chat', to: 'postgres', bend: [-1, 0] },
    { from: 'api', to: 'redis' },
    { from: 'chat', to: 'redis' },
    { from: 'app', to: 's3', bend: [0, 0.4] },
    { from: 'api', to: 'ses' },
    { from: 'chat', to: 'api', kind: 'fallback' },
    { from: 'api', to: 's3', kind: 'fallback', bend: [2.7, -1.6] },
    { from: 'prometheus', to: 'api', kind: 'monitor' },
    { from: 'grafana', to: 'prometheus', kind: 'monitor' },
];

const EDGE_STYLES = {
    request: { color: 'accent', opacity: 0.5, radius: 0.022, pieces: 1, fill: 1, speed: 0.26, pulse: 1 },
    fallback: { color: 'warn', opacity: 0.55, radius: 0.022, pieces: 9, fill: 0.56, speed: 0.16, pulse: 1 },
    monitor: { color: 'text-muted', opacity: 0.35, radius: 0.018, pieces: 14, fill: 0.28, speed: 0.12, pulse: 0.55 },
};

const HINT = 'Select a part to trace its connections.';

// Extent of the diagram in the units above, including shapes and pills.
const SPAN = { left: -2.9, right: 4.3, bottom: -5.4, top: 5.2 };

function ground(u, v) {
    const depth = v / Math.sin(ELEVATION);
    return new Vector3(
        u * Math.cos(AZIMUTH) - depth * Math.sin(AZIMUTH),
        0,
        -u * Math.sin(AZIMUTH) - depth * Math.cos(AZIMUTH),
    );
}

function buildShape(id, colors, tone) {
    const group = new Group();
    const body = new MeshStandardMaterial({ color: colors['surface-2'], roughness: 0.55, metalness: 0.25,
        emissive: tone, emissiveIntensity: 0.07 });
    const trim = new LineBasicMaterial({ color: tone, transparent: true, opacity: 0.9 });
    const lit = new MeshBasicMaterial({ color: tone });

    const solid = (geometry, x = 0, y = 0, z = 0, material = body, outline = true) => {
        const mesh = new Mesh(geometry, material);
        mesh.position.set(x, y, z);
        if (outline) mesh.add(new LineSegments(new EdgesGeometry(geometry, 30), trim));
        group.add(mesh);
        return mesh;
    };

    if (id === 'app' || id === 'admin') {
        // Upright screen: browser bar for the app, dashboard tiles for the admin panel.
        const screen = new Group();
        group.add(screen);
        screen.add(solid(new BoxGeometry(1.25, 0.9, 0.12), 0, 0.62));
        const panel = (w, h, x, y) => {
            const mesh = new Mesh(new BoxGeometry(w, h, 0.03), lit);
            mesh.position.set(x, y, 0.075);
            screen.add(mesh);
        };
        if (id === 'app') {
            panel(1.05, 0.09, 0, 0.93);
            panel(0.62, 0.07, -0.2, 0.68);
            panel(0.85, 0.07, -0.085, 0.5);
        } else {
            panel(0.45, 0.28, -0.28, 0.79);
            panel(0.45, 0.28, 0.28, 0.79);
            panel(1.01, 0.2, 0, 0.42);
        }
        screen.rotation.y = AZIMUTH;
    } else if (id === 'api') {
        for (let i = 0; i < 3; i += 1) {
            solid(new BoxGeometry(1.05, 0.24, 1.05), 0, 0.2 + i * 0.31);
        }
    } else if (id === 'chat') {
        solid(new BoxGeometry(1.15, 0.68, 0.55), 0, 0.66);
        const tail = solid(new CylinderGeometry(0, 0.2, 0.34, 4), -0.3, 0.22);
        tail.rotation.x = Math.PI;
        for (let i = -1; i <= 1; i += 1) {
            solid(new BoxGeometry(0.14, 0.14, 0.04), i * 0.28, 0.66, 0.29, lit, false);
        }
        group.rotation.y = AZIMUTH;
    } else if (id === 'redis') {
        solid(new OctahedronGeometry(0.66), 0, 0.72);
        const ring = solid(new TorusGeometry(0.72, 0.025, 8, 48), 0, 0.72, 0, lit, false);
        ring.rotation.x = Math.PI / 2;
    } else if (id === 'postgres') {
        for (let i = 0; i < 3; i += 1) {
            solid(new CylinderGeometry(0.6, 0.6, 0.25, 32), 0, 0.2 + i * 0.31);
        }
    } else if (id === 'ses') {
        // Envelope: a slab with a folded flap.
        solid(new BoxGeometry(1.15, 0.75, 0.22), 0, 0.56);
        for (const side of [-1, 1]) {
            const flap = solid(new BoxGeometry(0.69, 0.05, 0.03), side * 0.285, 0.72, 0.125, lit, false);
            flap.rotation.z = side * 0.55;
        }
        group.rotation.y = AZIMUTH;
    } else if (id === 'prometheus') {
        // Torch.
        solid(new CylinderGeometry(0.34, 0.16, 0.62, 8), 0, 0.37);
        solid(new CylinderGeometry(0, 0.27, 0.55, 6), 0, 1);
    } else if (id === 'grafana') {
        // Bar chart.
        [0.45, 0.95, 0.68].forEach((height, i) => {
            solid(new BoxGeometry(0.28, height, 0.28), (i - 1) * 0.4, 0.06 + height / 2);
        });
        group.rotation.y = AZIMUTH;
    } else {
        const wall = body.clone();
        wall.side = 2;
        solid(new CylinderGeometry(0.62, 0.45, 0.85, 24, 1, true), 0, 0.52, 0, wall, false);
        solid(new CylinderGeometry(0.45, 0.45, 0.05, 24), 0, 0.11);
        for (const [radius, y] of [[0.62, 0.945], [0.53, 0.52]]) {
            const rim = solid(new TorusGeometry(radius, 0.035, 8, 40), 0, y, 0, lit, false);
            rim.rotation.x = Math.PI / 2;
        }
    }

    const pad = new CylinderGeometry(0.88, 0.88, 0.06, 6);
    const base = solid(pad, 0, 0, 0, new MeshStandardMaterial({ color: colors.surface, roughness: 0.8,
        transparent: true, opacity: 0.92 }), false);
    const outline = new LineSegments(new EdgesGeometry(pad, 30),
        new LineBasicMaterial({ color: tone, transparent: true, opacity: 0.35 }));
    base.add(outline);
    return group;
}

function floorGrid(color) {
    const points = [];
    for (let i = -8; i <= 8; i += 1) {
        points.push(i * 0.9, 0, -7.2, i * 0.9, 0, 7.2, -7.2, 0, i * 0.9, 7.2, 0, i * 0.9);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
    const grid = new LineSegments(geometry, new LineBasicMaterial({ color, transparent: true, opacity: 0.28 }));
    grid.position.y = -0.06;
    return grid;
}

export function mount(element, options) {
    const stage = createStage(element, { ...options, name: 'system-map' });
    const { scene, camera, colors, labels, canvas, signal, lite } = stage;
    // Wide containers get the same layout spread sideways.
    const spread = element.clientWidth > 800 ? 1.6 : 1;
    const grid = floorGrid(colors.border);
    grid.scale.x = spread;
    scene.add(grid);

    const nodes = new Map();
    for (const data of NODES) {
        const position = ground(data.u * spread, data.v);
        const group = buildShape(data.id, colors, colors[data.tone]);
        group.position.copy(position);
        group.userData.id = data.id;
        scene.add(group);

        const button = html('button', 'scene-3d__node', data.label);
        button.type = 'button';
        button.dataset.node = data.id;
        button.setAttribute('aria-pressed', 'false');
        const description = html('span', 'scene-3d__sr', `${data.layer} layer. ${data.text}`);
        description.id = `system-map-${data.id}`;
        button.setAttribute('aria-describedby', description.id);
        labels.append(button, description);
        nodes.set(data.id, { ...data, position, group, button });
    }

    const layers = LAYERS.map((data) => {
        const label = html('span', 'scene-3d__layer', data.label);
        label.setAttribute('aria-hidden', 'true');
        labels.append(label);
        return { label, position: ground(data.u * spread, data.v) };
    });

    const glow = glowTexture();
    const edges = EDGES.map((data, index) => {
        const start = nodes.get(data.from).position.clone().setY(0.12);
        const end = nodes.get(data.to).position.clone().setY(0.12);
        const direction = end.clone().sub(start).normalize();
        start.addScaledVector(direction, 0.85);
        end.addScaledVector(direction, -0.85);
        const middle = start.clone().add(end).multiplyScalar(0.5).setY(0.55);
        if (data.bend) middle.add(ground(data.bend[0] * spread, data.bend[1]));
        const curve = new QuadraticBezierCurve3(start, middle, end);

        const kind = data.kind ?? 'request';
        const style = EDGE_STYLES[kind];
        const color = colors[style.color];
        const material = new MeshBasicMaterial({ color, transparent: true, opacity: style.opacity });
        if (style.pieces === 1) {
            scene.add(new Mesh(new TubeGeometry(curve, 32, style.radius, 6), material));
        } else {
            for (let i = 0; i < style.pieces; i += 1) {
                const piece = new QuadraticBezierCurve3(
                    curve.getPoint(i / style.pieces),
                    curve.getPoint((i + style.fill / 2) / style.pieces),
                    curve.getPoint((i + style.fill) / style.pieces),
                );
                scene.add(new Mesh(new TubeGeometry(piece, 3, style.radius, 6), material));
            }
        }

        const count = lite || kind !== 'request' ? 1 : 2;
        const pulses = Array.from({ length: count }, (_, i) => {
            const sprite = new Sprite(new SpriteMaterial({ map: glow, color,
                transparent: true, depthWrite: false, blending: AdditiveBlending }));
            sprite.userData.offset = (i / count + index * 0.137) % 1;
            scene.add(sprite);
            return sprite;
        });
        return { ...data, style, curve, material, pulses };
    });

    const legend = html('p', 'scene-3d__legend');
    legend.append(html('span', 'scene-3d__key', 'Request'), html('span', 'scene-3d__key scene-3d__key--fallback', 'Fallback'),
        html('span', 'scene-3d__key scene-3d__key--monitor', 'Monitoring'));
    stage.header.append(legend);
    const caption = html('p', 'scene-3d__caption', HINT);
    caption.setAttribute('aria-hidden', 'true');
    stage.footer.append(caption);

    let hovered = null;
    let focused = null;
    let pinned = null;
    let shown = null;

    function highlight() {
        const id = hovered ?? focused ?? pinned;
        if (id === shown) return;
        shown = id;
        const linked = new Set([id]);
        for (const edge of edges) {
            const on = !id || edge.from === id || edge.to === id;
            edge.material.opacity = !id ? edge.style.opacity : on ? 1 : 0.1;
            edge.pulses.forEach((pulse) => { pulse.visible = on; });
            if (id && on) linked.add(edge.from).add(edge.to);
        }
        for (const node of nodes.values()) {
            const dim = Boolean(id) && !linked.has(node.id);
            node.button.classList.toggle('is-dim', dim);
            node.button.classList.toggle('is-active', node.id === id);
            node.group.scale.setScalar(node.id === id ? 1.14 : dim ? 0.9 : 1);
        }
        caption.textContent = id ? `${nodes.get(id).label}: ${nodes.get(id).text}` : HINT;
        element.dataset.sceneNode = id ?? '';
        stage.redraw();
    }

    function pin(id) {
        pinned = id === pinned ? null : id;
        if (!pinned) {
            focused = null;
            hovered = null;
        }
        nodes.forEach((node) => node.button.setAttribute('aria-pressed', String(node.id === pinned)));
        highlight();
    }

    for (const node of nodes.values()) {
        const { button, id } = node;
        button.addEventListener('pointerenter', (event) => {
            if (event.pointerType === 'mouse') { hovered = id; highlight(); }
        }, { signal });
        button.addEventListener('pointerleave', () => { hovered = null; highlight(); }, { signal });
        button.addEventListener('focus', () => {
            if (button.matches(':focus-visible')) { focused = id; highlight(); }
        }, { signal });
        button.addEventListener('blur', () => { focused = null; highlight(); }, { signal });
        button.addEventListener('click', () => pin(id), { signal });
    }

    const raycaster = new Raycaster();
    const cursor = new Vector2();
    const groups = [...nodes.values()].map((node) => node.group);
    function pick(event) {
        const box = canvas.getBoundingClientRect();
        cursor.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
        raycaster.setFromCamera(cursor, camera);
        let object = raycaster.intersectObjects(groups, true).find((hit) => hit.object.isMesh)?.object;
        while (object && !object.userData.id) object = object.parent;
        return object?.userData.id ?? null;
    }
    canvas.addEventListener('pointermove', (event) => {
        if (event.pointerType !== 'mouse') return;
        hovered = pick(event);
        canvas.style.cursor = hovered ? 'pointer' : '';
        highlight();
    }, { signal });
    canvas.addEventListener('pointerleave', () => { hovered = null; highlight(); }, { signal });
    canvas.addEventListener('click', (event) => {
        const id = pick(event);
        if (id) pin(id);
        else if (pinned) pin(pinned);
    }, { signal });
    element.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        focused = null;
        hovered = null;
        if (pinned) pin(pinned);
        else highlight();
    }, { signal });

    const center = ground(((SPAN.left + SPAN.right) / 2) * spread, (SPAN.bottom + SPAN.top) / 2);
    const direction = new Vector3();
    const anchor = new Vector3();
    let zoom = 1;
    let azimuth = AZIMUTH;
    let elevation = ELEVATION;

    function aim() {
        direction.set(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation));
        camera.position.copy(center).addScaledVector(direction, 40);
        camera.lookAt(center);
        camera.updateMatrixWorld();
    }

    function placeLabels() {
        for (const node of nodes.values()) {
            anchor.copy(node.position);
            stage.place(node.button, anchor, 0, zoom * 0.55 + 9);
        }
        for (const layer of layers) stage.place(layer.label, layer.position);
    }

    function frame(time, delta) {
        const ease = Math.min(delta * 4, 1);
        azimuth += (AZIMUTH + stage.pointer.x * 0.07 + Math.sin(time * 0.25) * 0.015 - azimuth) * ease;
        elevation += (ELEVATION + stage.pointer.y * 0.035 - elevation) * ease;
        aim();
        let i = 0;
        for (const node of nodes.values()) {
            node.group.position.y = Math.sin(time * 0.9 + i * 1.3) * 0.035;
            i += 1;
        }
        const size = Math.max(0.34, 13 / zoom);
        for (const edge of edges) {
            for (const pulse of edge.pulses) {
                const progress = (pulse.userData.offset + time * edge.style.speed) % 1;
                edge.curve.getPoint(progress, pulse.position);
                pulse.scale.setScalar(size * edge.style.pulse * Math.min(1, Math.sin(progress * Math.PI) * 2.5));
            }
        }
        placeLabels();
    }

    function resize(width, height) {
        // Pixels per world unit, leaving room for half a pill at each side.
        zoom = Math.min((width - 96) / ((SPAN.right - SPAN.left) * spread), (height - 12) / (SPAN.top - SPAN.bottom));
        element.classList.toggle('is-narrow', width < 320);
        camera.left = -width / zoom / 2;
        camera.right = width / zoom / 2;
        camera.top = height / zoom / 2;
        camera.bottom = -height / zoom / 2;
        camera.updateProjectionMatrix();
        aim();
    }

    stage.start(frame, resize);
    return stage;
}
