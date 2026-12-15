/* ---------- new world plan ---------- */
// The new world's plan (docs/new-world-build.md, step G1). js/nwdata.js is a plain script shared with the map page
// (docs/world-map.html); importing it sets globalThis.NW. This module hands it on to the game, with each place in
// world metres. In the console: nwCities() lists the cities (and towns, villages, airports with nwPlaces(kind)).
import './nwdata.js';
import './nwrelief.js';  // (adds NW.relief and NW.coast: the land, js/nwworld.js)
import './nwstreets.js';  // (sets NSG: the street grower, shared with the map page; step P3)

const NW = globalThis.NW;
// map km -> world metres, and back ([x, z])
const nwWorld = (mx, my) => NW.toWorld(mx, my);
const nwMap = (x, z) => NW.toMap(x, z);
// the places of one kind ('cities', 'towns', 'villages', 'airports') with their world coordinates
function nwPlaces(kind = 'cities') {
  const L = {cities: NW.CITIES, towns: NW.TOWNS, villages: NW.VILLS, airports: NW.AIRPORTS}[kind];
  if (!L) return [];
  return L.map(p => { const [x, z] = nwWorld(p[1], p[2]); return {name: p[0], x: Math.round(x), z: Math.round(z), mx: p[1], my: p[2]}; });
}
function nwCities() { const L = nwPlaces('cities'); console.table(L); return L; }

export {NW, nwWorld, nwMap, nwPlaces, nwCities};
