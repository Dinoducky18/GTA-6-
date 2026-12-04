// Houston: a place holder until its own round fills it in (docs/ADDING-A-CITY.md). While `ready` is
// false the city is shown as "coming" in the chooser and cannot be flown to. The area below is a
// first suggestion (about 12 km x 10 km round the centre): the city's session decides it.
export default {
    id: 'houston',
    name: 'Houston',
    state: 'Texas',
    ready: false,
    blurb: '',
    area: { w: -95.430, e: -95.305, s: 29.705, n: 29.795 },
    districts: [],
    belt: { depth: 1800, rim: 'hills' },
    waters: [],
    police: 'Houston Police',
    biome: { trees: 'temperate', ground: 'temperate', beyond: 'hills' },
    weather: { climate: 'temperate' },
    colors: { sign: '#0a6a3a', taxi: '#f7b500', police: ['#ffffff', '#1a1a1a'] },
    flights: [],
    landmarks: [],
    cast: [],
};
