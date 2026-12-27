// Switchboard's call flow. Lines follow the path of a forwarded call and what it leaves behind.
import {
    BoxGeometry, CylinderGeometry, Group, Mesh, SphereGeometry, TorusGeometry,
} from '../../vendor/three/three.module.min.js';
import {
    AZIMUTH, bucketShape, databaseShape, mountDiagram, screenShape, stackShape,
} from './diagram.js';

// u and v are screen-aligned positions. Lines avoid other nodes and labels: keep that true when moving things.
const NODES = [
    { id: 'caller', label: 'Caller', layer: 'Phone', u: -2.5, v: 4.3, tone: 'text-muted',
        text: 'Rings your mobile number.' },
    { id: 'phone', label: 'Your phone', layer: 'Phone', u: 0.1, v: 4.3, tone: 'accent-2',
        text: 'Carrier call forwarding sends the call on to one shared number.' },
    { id: 'api', label: 'API', layer: 'Services', u: 0.3, v: -2.3, tone: 'accent',
        text: 'Django REST Framework. Screens the forwarded call before it reaches LiveKit, then stores the record.' },
    { id: 'agent', label: 'Voice agent', layer: 'Services', u: -1, v: 0.2, tone: 'accent',
        text: 'Python LiveKit agent. Speech-to-text, a language model and text-to-speech.' },
    { id: 'livekit', label: 'LiveKit', layer: 'Services', u: 1, v: 2.1, tone: 'accent',
        text: 'The call\u2019s room. Carries audio to the agent and the live transcript to the apps.' },
    { id: 'web', label: 'Web app', layer: 'Apps', u: 4, v: -1.5, tone: 'accent-2',
        text: 'React. Live transcript, REST to the API, presigned profile picture upload to S3.' },
    { id: 'mobile', label: 'Mobile app', layer: 'Apps', u: 1.9, v: -0.1, tone: 'accent-2',
        text: 'React Native with Expo. Live transcript and REST to the API.' },
    { id: 'postgres', label: 'PostgreSQL', layer: 'Data', u: 0.1, v: -4.5, tone: 'warn',
        text: 'Accounts, call records, answer rules and transcripts.' },
    { id: 's3', label: 'S3', layer: 'Data', u: 2.7, v: -3.8, tone: 'warn',
        text: 'Private storage for profile pictures.' },
];

const LAYERS = [
    { label: 'Phone', u: -2.3, v: 2.7 },
    { label: 'Services', u: -2.3, v: -1.4 },
    { label: 'Apps', u: 3.3, v: 1.5 },
    { label: 'Data', u: -2, v: -4.3 },
];

// kind: audio (solid), transcript (dashed), data (dotted). bend shifts the curve sideways (u, v).
const EDGES = [
    { from: 'caller', to: 'phone', kind: 'audio' },
    { from: 'phone', to: 'livekit', kind: 'audio' },
    { from: 'livekit', to: 'agent', kind: 'audio', both: true },
    { from: 'livekit', to: 'web', kind: 'transcript', bend: [0.7, 0.7] },
    { from: 'livekit', to: 'mobile', kind: 'transcript' },
    { from: 'api', to: 'livekit', kind: 'data' },
    { from: 'agent', to: 'api', kind: 'data' },
    { from: 'web', to: 'api', kind: 'data' },
    { from: 'mobile', to: 'api', kind: 'data' },
    { from: 'api', to: 'postgres', kind: 'data' },
    { from: 'web', to: 's3', kind: 'data' },
];

const EDGE_STYLES = {
    audio: { color: 'accent', opacity: 0.55, radius: 0.022, pieces: 1, fill: 1, speed: 0.26, pulse: 1, count: 2 },
    transcript: { color: 'warn', opacity: 0.55, radius: 0.022, pieces: 9, fill: 0.56, speed: 0.2, pulse: 1, count: 1 },
    data: { color: 'text-muted', opacity: 0.45, radius: 0.018, pieces: 14, fill: 0.28, speed: 0.14, pulse: 0.55, count: 1 },
};

// Extent of the diagram in the units above, including shapes and pills.
const SPAN = { left: -2.9, right: 4.3, bottom: -5.4, top: 5.2 };

// Upright handset with a lit screen.
const handsetShape = ({ group, solid, lit }) => {
    const handset = new Group();
    group.add(handset);
    handset.add(solid(new BoxGeometry(0.62, 1.1, 0.12), 0, 0.68));
    const screen = new Mesh(new BoxGeometry(0.44, 0.78, 0.03), lit);
    screen.position.set(0, 0.7, 0.075);
    screen.scale.set(0.9, 0.9, 1);
    handset.add(screen);
    handset.rotation.y = AZIMUTH;
};

const SHAPES = {
    caller({ solid }) {
        solid(new CylinderGeometry(0.26, 0.48, 0.62, 8), 0, 0.37);
        solid(new SphereGeometry(0.28, 12, 8), 0, 0.98);
    },
    phone: handsetShape,
    mobile: handsetShape,
    agent({ group, solid, lit }) {
        solid(new BoxGeometry(1, 0.72, 0.62), 0, 0.55);
        solid(new CylinderGeometry(0.03, 0.03, 0.26, 6), 0, 1.04, 0, lit, false);
        solid(new SphereGeometry(0.09, 8, 6), 0, 1.2, 0, lit, false);
        for (const x of [-0.22, 0.22]) solid(new BoxGeometry(0.16, 0.16, 0.04), x, 0.6, 0.33, lit, false);
        group.rotation.y = AZIMUTH;
    },
    livekit({ solid, lit }) {
        solid(new SphereGeometry(0.36, 16, 12), 0, 0.72);
        for (const tilt of [Math.PI / 2, Math.PI / 5]) {
            const ring = solid(new TorusGeometry(0.66, 0.03, 8, 48), 0, 0.72, 0, lit, false);
            ring.rotation.x = tilt;
        }
    },
    api: stackShape,
    web: screenShape([[1.05, 0.09, 0, 0.93], [0.62, 0.07, -0.2, 0.68], [0.85, 0.07, -0.085, 0.5]]),
    postgres: databaseShape,
    s3: bucketShape,
};

export function mount(element, options) {
    return mountDiagram(element, options, {
        name: 'call-flow',
        nodes: NODES,
        layers: LAYERS,
        edges: EDGES,
        edgeStyles: EDGE_STYLES,
        // The legend's dashed and dotted keys are the ones the system map already defines.
        legend: [['Call audio'], ['Data', 'monitor'], ['Live transcript', 'fallback']],
        span: SPAN,
        shapes: SHAPES,
    });
}
