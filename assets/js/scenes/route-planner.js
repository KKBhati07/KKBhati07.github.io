// Greedy assignment versus local search on the same made-up bookings.
import {
    AdditiveBlending, BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute,
    Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
    SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, Vector3,
} from '../../vendor/three/three.module.min.js';
import { BOOKINGS, CAPACITY, INSPECTORS, greedy, optimize, routeLength, totalDistance } from './routing.js';
import { createStage, glowTexture, html } from './stage.js';

const ELEVATION = 0.92;
const WIDTH = 20;
const DEPTH = 12;
const DRAW_SECONDS = 1.4;

// Narrow screens are width-limited, so the drawing is stretched in depth to use the spare height.
// Display only: distances come from routing.js.
let stretch = 1;
const toWorld = (point, y = 0) => new Vector3(point.x - WIDTH / 2, y, (DEPTH / 2 - point.y) * stretch);

function ground(colors) {
    const group = new Group();
    const plane = new Mesh(new PlaneGeometry(WIDTH + 1.2, DEPTH * stretch + 1.2),
        new MeshStandardMaterial({ color: colors.surface, roughness: 0.95 }));
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = -0.05;
    group.add(plane);

    const points = [];
    for (let x = -WIDTH / 2; x <= WIDTH / 2; x += 2) points.push(x, 0, -DEPTH / 2 * stretch, x, 0, DEPTH / 2 * stretch);
    for (let z = -DEPTH / 2; z <= DEPTH / 2; z += 2) points.push(-WIDTH / 2, 0, z * stretch, WIDTH / 2, 0, z * stretch);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
    group.add(new LineSegments(geometry, new LineBasicMaterial({ color: colors.border, transparent: true, opacity: 0.7 })));
    return group;
}

function buildPlan(routes, tones) {
    const group = new Group();
    const paths = routes.map((route, i) => {
        const points = [INSPECTORS[i], ...route.map((index) => BOOKINGS[index])].map((p) => toWorld(p, 0.08));
        const material = new MeshBasicMaterial({ color: tones[i], transparent: true });
        const segments = [];
        let length = 0;
        for (let j = 1; j < points.length; j += 1) {
            const size = points[j].distanceTo(points[j - 1]);
            const mesh = new Mesh(new BoxGeometry(0.13, 0.05, 1).translate(0, 0, 0.5), material);
            mesh.position.copy(points[j - 1]);
            mesh.lookAt(points[j]);
            group.add(mesh);
            segments.push({ mesh, from: points[j - 1], to: points[j], start: length, size });
            length += size;
        }
        return { segments, length, material };
    });
    return { routes, group, paths, total: totalDistance(routes), progress: 0, fade: 0 };
}

function pointAlong(path, distance, target) {
    const segment = path.segments.find((s) => distance <= s.start + s.size) ?? path.segments.at(-1);
    return target.lerpVectors(segment.from, segment.to, Math.min(Math.max((distance - segment.start) / segment.size, 0), 1));
}

export function mount(element, options) {
    const stage = createStage(element, { ...options, name: 'route-planner' });
    const { scene, camera, colors, labels, signal } = stage;
    const tones = [colors.accent, colors['accent-2'], colors.warn];
    stretch = element.clientWidth < 500 ? 1.4 : 1;
    scene.add(ground(colors));

    const first = greedy();
    const plans = { greedy: buildPlan(first, tones), optimized: buildPlan(optimize(first), tones) };
    for (const plan of Object.values(plans)) scene.add(plan.group);

    const glow = glowTexture();
    const inspectors = INSPECTORS.map((inspector, i) => {
        const base = new Mesh(new CylinderGeometry(0.42, 0.42, 0.18, 6),
            new MeshStandardMaterial({ color: tones[i], emissive: tones[i], emissiveIntensity: 0.25, roughness: 0.5 }));
        base.position.copy(toWorld(inspector, 0.09));
        const vehicle = new Mesh(new ConeGeometry(0.24, 0.55, 4),
            new MeshStandardMaterial({ color: colors.text, emissive: tones[i], emissiveIntensity: 0.55 }));
        vehicle.rotation.x = Math.PI;
        const halo = new Sprite(new SpriteMaterial({ map: glow, color: tones[i], transparent: true,
            depthWrite: false, blending: AdditiveBlending }));
        halo.scale.setScalar(1.6);
        scene.add(base, vehicle, halo);

        const label = html('span', `scene-3d__marker scene-3d__marker--${i}`, inspector.id);
        label.setAttribute('aria-hidden', 'true');
        labels.append(label);
        return { base, vehicle, halo, label };
    });

    const bookings = BOOKINGS.map((booking, i) => {
        const material = new MeshStandardMaterial({ color: colors.text, roughness: 0.45 });
        const pin = new Mesh(new SphereGeometry(0.2, 16, 12), material);
        pin.position.copy(toWorld(booking, 0.42));
        const stem = new Mesh(new CylinderGeometry(0.035, 0.035, 0.4, 8), material);
        stem.position.copy(toWorld(booking, 0.2));
        const ring = new Mesh(new TorusGeometry(0.32, 0.03, 6, 32), material);
        ring.rotation.x = Math.PI / 2;
        ring.position.copy(toWorld(booking, 0.03));
        scene.add(pin, stem, ring);

        const label = html('span', 'scene-3d__order', String(i + 1));
        label.setAttribute('aria-hidden', 'true');
        labels.append(label);
        return { material, pin, label };
    });

    const toggle = html('div', 'scene-3d__toggle');
    toggle.setAttribute('role', 'group');
    toggle.setAttribute('aria-label', 'Routing method');
    const totals = html('p', 'scene-3d__totals');
    totals.setAttribute('role', 'status');
    const views = {};
    for (const [key, name] of [['greedy', 'Greedy'], ['optimized', 'Optimized']]) {
        const button = html('button', 'scene-3d__button', name);
        button.type = 'button';
        button.dataset.mode = key;
        button.addEventListener('click', () => show(key), { signal });
        toggle.append(button);

        const total = html('span', 'scene-3d__total');
        total.dataset.total = key;
        total.append(`${name} `, html('strong', null, plans[key].total.toFixed(1)));
        totals.append(total);
        views[key] = { button, total };
    }
    totals.prepend(html('span', 'scene-3d__totals-label', 'Distance (units)'));
    stage.header.append(toggle, totals);

    const list = html('ul', 'scene-3d__stats');
    const stats = INSPECTORS.map(() => {
        const item = html('li');
        list.append(item);
        return item;
    });
    stage.footer.append(list, html('p', 'scene-3d__caption',
        'Illustrative data, not production results. Numbers show arrival order.'));

    let mode = null;

    function show(next) {
        if (next === mode) return;
        mode = next;
        const plan = plans[mode];
        plan.progress = 0;
        for (const [key, { button, total }] of Object.entries(views)) {
            button.setAttribute('aria-pressed', String(key === mode));
            total.classList.toggle('is-active', key === mode);
        }
        plan.routes.forEach((route, i) => {
            const long = (text) => html('span', 'scene-3d__long', text);
            stats[i].replaceChildren(long('Inspector '), `${INSPECTORS[i].id}: ${route.length}/${CAPACITY}`,
                long(' bookings'), `, ${routeLength(INSPECTORS[i], route).toFixed(1)}`);
            for (const index of route) bookings[index].material.color.set(tones[i]);
        });
        element.dataset.sceneMode = mode;
        stage.redraw();
    }

    const anchor = new Vector3();
    const direction = new Vector3();
    let azimuth = 0;
    let elevation = ELEVATION;
    let zoom = 1;

    function aim() {
        direction.set(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation));
        camera.position.copy(direction).multiplyScalar(40);
        camera.lookAt(0, 0, 0);
        camera.updateMatrixWorld();
    }

    function animatePlan(plan, active, delta) {
        if (active) {
            plan.progress = Math.min(plan.progress + delta / DRAW_SECONDS, 1);
            plan.fade = Math.min(plan.fade + delta * 4, 1);
        } else {
            plan.fade = Math.max(plan.fade - delta * 3, 0);
        }
        plan.group.visible = plan.fade > 0;
        const eased = 1 - (1 - plan.progress) ** 2;
        for (const path of plan.paths) {
            path.material.opacity = plan.fade * 0.9;
            const drawn = path.length * eased;
            for (const segment of path.segments) {
                const length = Math.min(Math.max(drawn - segment.start, 0), segment.size);
                segment.mesh.visible = length > 0;
                segment.mesh.scale.z = Math.max(length, 0.001);
            }
        }
    }

    let travel = 0;
    function frame(time, delta) {
        const ease = Math.min(delta * 4, 1);
        azimuth += (stage.pointer.x * 0.06 - azimuth) * ease;
        elevation += (ELEVATION + stage.pointer.y * 0.04 - elevation) * ease;
        aim();
        // The first frame shows the finished plan, so the still image is already meaningful.
        if (delta === 0 && travel === 0) {
            plans[mode].progress = 1;
            plans[mode].fade = 1;
        }
        travel += delta;
        for (const [key, plan] of Object.entries(plans)) animatePlan(plan, key === mode, delta);

        const plan = plans[mode];
        inspectors.forEach((inspector, i) => {
            const path = plan.paths[i];
            if (path.length) {
                const distance = plan.progress < 1 ? path.length * (1 - (1 - plan.progress) ** 2) : (travel * 3.2) % path.length;
                pointAlong(path, distance, inspector.vehicle.position);
            } else {
                inspector.vehicle.position.copy(inspector.base.position);
            }
            inspector.halo.position.copy(inspector.vehicle.position).setY(0.25);
            inspector.vehicle.position.y = 0.55;
            stage.place(inspector.label, inspector.base.position, -18, 0);
        });
        for (const booking of bookings) stage.place(booking.label, anchor.copy(booking.pin.position), 0, -14);
    }

    function resize(width, height) {
        zoom = Math.min((width - 24) / (WIDTH + 1.2), (height - 40) / (DEPTH * stretch * Math.sin(ELEVATION) + 0.6));
        camera.left = -width / zoom / 2;
        camera.right = width / zoom / 2;
        camera.top = height / zoom / 2;
        camera.bottom = -height / zoom / 2;
        camera.updateProjectionMatrix();
        aim();
    }

    show('greedy');
    stage.start(frame, resize);
    return stage;
}
