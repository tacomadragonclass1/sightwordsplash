import { sampleRoute, villageLayout } from '../src/world.js';
const route = sampleRoute(0.05);
const t0 = Date.now();
const v = villageLayout(route);
const by = {}; v.buildings.forEach((b) => by[b.type] = (by[b.type] || 0) + 1);
console.log('ms', Date.now() - t0, by, 'lamps', v.lamps.length, 'pines', v.pines.length, 'snowmen', v.snowmen.length);
