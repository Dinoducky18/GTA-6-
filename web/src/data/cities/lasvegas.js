// Las Vegas: a place holder until its own round fills it in (docs/ADDING-A-CITY.md). While `ready` is
// false the city is shown as "coming" in the chooser and cannot be flown to. The area below is a
// first suggestion (about 12 km x 10 km round the centre): the city's session decides it.
export default {
    id: 'lasvegas',
    name: 'Las Vegas',
    state: 'Nevada',
    ready: false,
    blurb: '',
    area: { w: -115.225, e: -115.090, s: 36.080, n: 36.170 },
    districts: [],
    belt: { depth: 1800, rim: 'hills' },
    waters: [],
    police: 'Las Vegas Police',
    biome: { trees: 'temperate', ground: 'temperate', beyond: 'hills' },
    weather: { climate: 'temperate' },
    colors: { sign: '#0a6a3a', taxi: '#f7b500', police: ['#ffffff', '#1a1a1a'] },
    flights: [],
    landmarks: [],
    cast: [],
};
