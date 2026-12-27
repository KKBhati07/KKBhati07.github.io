// MarketMate as a small isometric diagram. Edges follow the mm-infra architecture notes.
import {
    BoxGeometry, CylinderGeometry, OctahedronGeometry, TorusGeometry,
} from '../../vendor/three/three.module.min.js';
import {
    AZIMUTH, bucketShape, databaseShape, mountDiagram, screenShape, stackShape,
} from './diagram.js';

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
    request: { color: 'accent', opacity: 0.5, radius: 0.022, pieces: 1, fill: 1, speed: 0.26, pulse: 1, count: 2 },
    fallback: { color: 'warn', opacity: 0.55, radius: 0.022, pieces: 9, fill: 0.56, speed: 0.16, pulse: 1, count: 1 },
    monitor: { color: 'text-muted', opacity: 0.35, radius: 0.018, pieces: 14, fill: 0.28, speed: 0.12, pulse: 0.55, count: 1 },
};

// Extent of the diagram in the units above, including shapes and pills.
const SPAN = { left: -2.9, right: 4.3, bottom: -5.4, top: 5.2 };

const SHAPES = {
    // Browser bar for the app, dashboard tiles for the admin panel.
    app: screenShape([[1.05, 0.09, 0, 0.93], [0.62, 0.07, -0.2, 0.68], [0.85, 0.07, -0.085, 0.5]]),
    admin: screenShape([[0.45, 0.28, -0.28, 0.79], [0.45, 0.28, 0.28, 0.79], [1.01, 0.2, 0, 0.42]]),
    api: stackShape,
    chat({ group, solid, lit }) {
        solid(new BoxGeometry(1.15, 0.68, 0.55), 0, 0.66);
        const tail = solid(new CylinderGeometry(0, 0.2, 0.34, 4), -0.3, 0.22);
        tail.rotation.x = Math.PI;
        for (let i = -1; i <= 1; i += 1) {
            solid(new BoxGeometry(0.14, 0.14, 0.04), i * 0.28, 0.66, 0.29, lit, false);
        }
        group.rotation.y = AZIMUTH;
    },
    redis({ solid, lit }) {
        solid(new OctahedronGeometry(0.66), 0, 0.72);
        const ring = solid(new TorusGeometry(0.72, 0.025, 8, 48), 0, 0.72, 0, lit, false);
        ring.rotation.x = Math.PI / 2;
    },
    postgres: databaseShape,
    ses({ group, solid, lit }) {
        // Envelope: a slab with a folded flap.
        solid(new BoxGeometry(1.15, 0.75, 0.22), 0, 0.56);
        for (const side of [-1, 1]) {
            const flap = solid(new BoxGeometry(0.69, 0.05, 0.03), side * 0.285, 0.72, 0.125, lit, false);
            flap.rotation.z = side * 0.55;
        }
        group.rotation.y = AZIMUTH;
    },
    prometheus({ solid }) {
        // Torch.
        solid(new CylinderGeometry(0.34, 0.16, 0.62, 8), 0, 0.37);
        solid(new CylinderGeometry(0, 0.27, 0.55, 6), 0, 1);
    },
    grafana({ group, solid }) {
        // Bar chart.
        [0.45, 0.95, 0.68].forEach((height, i) => {
            solid(new BoxGeometry(0.28, height, 0.28), (i - 1) * 0.4, 0.06 + height / 2);
        });
        group.rotation.y = AZIMUTH;
    },
    s3: bucketShape,
};

export function mount(element, options) {
    return mountDiagram(element, options, {
        name: 'system-map',
        nodes: NODES,
        layers: LAYERS,
        edges: EDGES,
        edgeStyles: EDGE_STYLES,
        legend: [['Request'], ['Fallback', 'fallback'], ['Monitoring', 'monitor']],
        span: SPAN,
        shapes: SHAPES,
    });
}
