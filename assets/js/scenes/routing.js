// Made-up, fixed data. Distances are straight lines on a 20 x 12 map.
export const CAPACITY = 5;

export const INSPECTORS = [
    { id: 'A', x: 2, y: 2 },
    { id: 'B', x: 10, y: 10.5 },
    { id: 'C', x: 18, y: 3 },
];

// Listed in arrival order.
export const BOOKINGS = [
    { x: 8, y: 6 }, { x: 15.5, y: 8.5 }, { x: 4, y: 9.5 }, { x: 12, y: 2 },
    { x: 17.5, y: 10.5 }, { x: 5.5, y: 3.5 }, { x: 1.5, y: 6.5 }, { x: 14, y: 5 },
    { x: 7, y: 11 }, { x: 9, y: 1.5 }, { x: 18.5, y: 6.5 }, { x: 11, y: 7.5 },
];

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function routeLength(start, route) {
    let total = 0;
    let previous = start;
    for (const index of route) {
        total += distance(previous, BOOKINGS[index]);
        previous = BOOKINGS[index];
    }
    return total;
}

export function totalDistance(routes) {
    return routes.reduce((sum, route, i) => sum + routeLength(INSPECTORS[i], route), 0);
}

// Each booking, as it arrives, goes to the closest inspector that still has room.
export function greedy() {
    const routes = INSPECTORS.map(() => []);
    const positions = INSPECTORS.map(({ x, y }) => ({ x, y }));
    BOOKINGS.forEach((booking, index) => {
        let best = -1;
        routes.forEach((route, i) => {
            if (route.length >= CAPACITY) return;
            if (best < 0 || distance(positions[i], booking) < distance(positions[best], booking)) best = i;
        });
        if (best < 0) return;
        routes[best].push(index);
        positions[best] = booking;
    });
    return routes;
}

function* neighbours(routes) {
    const copy = () => routes.map((route) => [...route]);
    for (let a = 0; a < routes.length; a += 1) {
        for (let i = 0; i < routes[a].length; i += 1) {
            for (let b = 0; b < routes.length; b += 1) {
                // Move one booking to another place or inspector.
                if (a !== b && routes[b].length >= CAPACITY) continue;
                const places = routes[b].length - (a === b ? 1 : 0);
                for (let j = 0; j <= places; j += 1) {
                    const next = copy();
                    const [moved] = next[a].splice(i, 1);
                    next[b].splice(j, 0, moved);
                    yield next;
                }
                // Swap two bookings.
                for (let j = 0; j < routes[b].length; j += 1) {
                    const next = copy();
                    [next[a][i], next[b][j]] = [next[b][j], next[a][i]];
                    yield next;
                }
            }
            // Reverse a stretch of one route (2-opt).
            for (let j = i + 1; j < routes[a].length; j += 1) {
                const next = copy();
                next[a].splice(i, j - i + 1, ...next[a].slice(i, j + 1).reverse());
                yield next;
            }
        }
        // Exchange the ends of two routes.
        for (let b = a + 1; b < routes.length; b += 1) {
            for (let i = 0; i <= routes[a].length; i += 1) {
                for (let j = 0; j <= routes[b].length; j += 1) {
                    const next = copy();
                    const tailA = next[a].splice(i);
                    next[a].push(...next[b].splice(j));
                    next[b].push(...tailA);
                    if (next[a].length <= CAPACITY && next[b].length <= CAPACITY) yield next;
                }
            }
        }
    }
}

// Local search from the greedy plan: keep taking the best improving change until none is left.
export function optimize(initial = greedy()) {
    let routes = initial;
    let best = totalDistance(routes);
    for (;;) {
        let improved = null;
        for (const candidate of neighbours(routes)) {
            const total = totalDistance(candidate);
            if (total < best - 1e-9) {
                best = total;
                improved = candidate;
            }
        }
        if (!improved) return routes;
        routes = improved;
    }
}
